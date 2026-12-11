import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  AIMessage,
  AIMessageChunk,
  type BaseMessage,
} from '@langchain/core/messages';
import type { ToolCall } from '@langchain/core/messages/tool';
import {
  type AiConfig,
  type AiProviderId,
  loadAiConfig,
  redactAiSecrets,
} from '../ai.config.js';
import {
  type CircuitSnapshot,
  ProviderCircuitBreaker,
} from './circuit-breaker.js';
import {
  AiStreamInterruptedError,
  AiUnavailableError,
  classifyLlmError,
  type ProviderAttemptFailure,
} from './llm-errors.js';
import {
  type ChatModelLike,
  type ChatToolDefinition,
  createConfiguredProviders,
  type RoutedProviderEntry,
} from './llm-provider.factory.js';

export interface RouterInvokeOptions {
  tools?: ChatToolDefinition[];
  temperature?: number;
  signal?: AbortSignal;
  preferredProvider?: AiProviderId;
}

export interface LlmTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface RouterInvokeResult {
  message: AIMessage;
  text: string;
  toolCalls: ToolCall[];
  providerUsed: AiProviderId;
  modelName: string;
  failoverOccurred: boolean;
  tokenUsage?: LlmTokenUsage;
}

export type RouterStreamEvent =
  | {
      type: 'delta';
      text: string;
      providerUsed: AiProviderId;
      failoverOccurred: boolean;
    }
  | {
      type: 'final';
      message: AIMessage;
      text: string;
      toolCalls: ToolCall[];
      providerUsed: AiProviderId;
      modelName: string;
      failoverOccurred: boolean;
      tokenUsage?: LlmTokenUsage;
    };

export interface ProviderStatusEntry {
  id: AiProviderId;
  configured: boolean;
  providerType: string | null;
  modelName: string | null;
  circuit: CircuitSnapshot;
}

export interface LlmRouterStatus {
  enabled: boolean;
  providerOrder: AiProviderId[];
  providers: ProviderStatusEntry[];
}

export interface LlmRouterDeps {
  config?: AiConfig;
  providers?: Map<AiProviderId, RoutedProviderEntry>;
  now?: () => number;
}

export function extractMessageText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  let out = '';
  for (const part of content) {
    if (typeof part === 'string') {
      out += part;
      continue;
    }
    if (part && typeof part === 'object') {
      const block = part as Record<string, unknown>;
      if (
        typeof block.text === 'string' &&
        (block.type === undefined ||
          block.type === 'text' ||
          block.type === 'output_text')
      ) {
        out += block.text;
      }
    }
  }
  return out;
}

function readNonNegativeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

export function extractTokenUsage(msg: unknown): LlmTokenUsage | undefined {
  if (!msg || typeof msg !== 'object') return undefined;
  const record = msg as Record<string, unknown>;

  const usageMeta = record.usage_metadata as Record<string, unknown> | undefined;
  if (usageMeta && typeof usageMeta === 'object') {
    const inputTokens = readNonNegativeInt(usageMeta.input_tokens);
    const outputTokens = readNonNegativeInt(usageMeta.output_tokens);
    const totalTokens =
      readNonNegativeInt(usageMeta.total_tokens) || inputTokens + outputTokens;
    if (totalTokens > 0) {
      return { inputTokens, outputTokens, totalTokens };
    }
  }

  const respMeta = record.response_metadata as Record<string, unknown> | undefined;
  const nested =
    (respMeta?.tokenUsage as Record<string, unknown> | undefined) ??
    (respMeta?.usage as Record<string, unknown> | undefined) ??
    (respMeta?.usageMetadata as Record<string, unknown> | undefined);
  if (nested && typeof nested === 'object') {
    const inputTokens = readNonNegativeInt(
      nested.promptTokens ?? nested.prompt_tokens ?? nested.input_tokens ?? nested.promptTokenCount,
    );
    const outputTokens = readNonNegativeInt(
      nested.completionTokens ??
        nested.completion_tokens ??
        nested.output_tokens ??
        nested.candidatesTokenCount,
    );
    const totalTokens =
      readNonNegativeInt(
        nested.totalTokens ?? nested.total_tokens ?? nested.totalTokenCount,
      ) || inputTokens + outputTokens;
    if (totalTokens > 0) {
      return { inputTokens, outputTokens, totalTokens };
    }
  }

  return undefined;
}

function readToolCalls(msg: unknown): ToolCall[] {
  if (!msg || typeof msg !== 'object') return [];
  const raw = (msg as { tool_calls?: unknown }).tool_calls;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (tc): tc is ToolCall =>
      Boolean(tc) && typeof tc === 'object' && typeof (tc as ToolCall).name === 'string',
  );
}

function buildCombinedSignal(
  timeoutMs: number,
  userSignal?: AbortSignal,
): {
  timeoutSignal: AbortSignal;
  combinedSignal: AbortSignal;
  cleanup: () => void;
} {
  const timeoutController = new AbortController();
  const timer = setTimeout(() => {
    timeoutController.abort(new DOMException('Request timeout', 'TimeoutError'));
  }, Math.max(1, timeoutMs));
  timer.unref?.();

  let combinedSignal: AbortSignal;
  let cleanupUserListener: (() => void) | undefined;

  if (userSignal) {
    if (typeof AbortSignal.any === 'function') {
      combinedSignal = AbortSignal.any([userSignal, timeoutController.signal]);
    } else {
      const combinedController = new AbortController();
      const forwardAbort = (reason: unknown) => {
        if (!combinedController.signal.aborted) {
          combinedController.abort(reason);
        }
      };
      if (userSignal.aborted) {
        forwardAbort(userSignal.reason);
      } else {
        const onUserAbort = () => forwardAbort(userSignal.reason);
        const onTimeoutAbort = () => forwardAbort(timeoutController.signal.reason);
        userSignal.addEventListener('abort', onUserAbort, { once: true });
        timeoutController.signal.addEventListener('abort', onTimeoutAbort, {
          once: true,
        });
        cleanupUserListener = () => {
          userSignal.removeEventListener('abort', onUserAbort);
          timeoutController.signal.removeEventListener('abort', onTimeoutAbort);
        };
      }
      combinedSignal = combinedController.signal;
    }
  } else {
    combinedSignal = timeoutController.signal;
  }

  return {
    timeoutSignal: timeoutController.signal,
    combinedSignal,
    cleanup: () => {
      clearTimeout(timer);
      cleanupUserListener?.();
    },
  };
}

function prepareModel(
  entry: RoutedProviderEntry,
  options?: RouterInvokeOptions,
): ChatModelLike {
  const base = entry.createModel(
    options?.temperature !== undefined
      ? { temperature: options.temperature }
      : undefined,
  );
  if (options?.tools && options.tools.length > 0 && base.bindTools) {
    return base.bindTools(options.tools);
  }
  return base;
}

@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);
  private readonly config: AiConfig;
  private readonly providers: Map<AiProviderId, RoutedProviderEntry>;
  private readonly breaker: ProviderCircuitBreaker;

  constructor(@Optional() deps?: LlmRouterDeps) {
    this.config = deps?.config ?? loadAiConfig();
    this.providers =
      deps?.providers ?? createConfiguredProviders(this.config);
    this.breaker = new ProviderCircuitBreaker({
      cooldownMs: this.config.circuitCooldownMs,
      failureThreshold: 2,
      now: deps?.now,
    });
  }

  private safeErrorSummary(rawMessage: string): string {
    return redactAiSecrets(rawMessage, this.config).slice(0, 240);
  }

  getToolExecutorProvider(): AiProviderId | null {
    const target = this.config.toolExecutorProvider;
    if (!target || !this.providers.has(target)) return null;
    if (!this.breaker.canAttempt(target)) return null;
    return target;
  }

  private resolveAttemptOrder(preferred?: AiProviderId): AiProviderId[] {
    if (!preferred || !this.config.providerOrder.includes(preferred)) {
      return this.config.providerOrder;
    }
    return [
      preferred,
      ...this.config.providerOrder.filter((id) => id !== preferred),
    ];
  }

  async invoke(
    messages: BaseMessage[],
    options?: RouterInvokeOptions,
  ): Promise<RouterInvokeResult> {
    if (options?.signal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }

    const attempts: ProviderAttemptFailure[] = [];
    let attemptIndex = 0;

    const attemptOrder = this.resolveAttemptOrder(options?.preferredProvider);
    for (let orderIdx = 0; orderIdx < attemptOrder.length; orderIdx += 1) {
      const providerId = attemptOrder[orderIdx]!;
      const entry = this.providers.get(providerId);
      if (!entry) continue;

      if (!this.breaker.canAttempt(providerId)) {
        const snap = this.breaker.getSnapshot(providerId);
        attempts.push({
          providerId,
          errorCode: 'CIRCUIT_OPEN',
          lastErrorCode: snap.lastErrorCode ?? undefined,
          retryAfterMs:
            snap.remainingCooldownMs > 0 ? snap.remainingCooldownMs : undefined,
        });
        continue;
      }

      const failoverOccurred = attemptIndex > 0;
      attemptIndex += 1;

      const hasRemainingBackup = attemptOrder
        .slice(orderIdx + 1)
        .some((id) => this.providers.has(id) && this.breaker.canAttempt(id));
      const effectiveTimeoutMs = hasRemainingBackup
        ? Math.min(this.config.timeoutMs, 12_000)
        : this.config.timeoutMs;

      const { timeoutSignal, combinedSignal, cleanup } = buildCombinedSignal(
        effectiveTimeoutMs,
        options?.signal,
      );

      try {
        const model = prepareModel(entry, options);
        const response = await model.invoke(messages, {
          signal: combinedSignal,
        });
        this.breaker.recordSuccess(providerId);
        const tokenUsage = extractTokenUsage(response);
        return {
          message: response,
          text: extractMessageText(response?.content),
          toolCalls: readToolCalls(response),
          providerUsed: providerId,
          modelName: entry.modelName,
          failoverOccurred,
          ...(tokenUsage ? { tokenUsage } : {}),
        };
      } catch (err) {
        const classified = classifyLlmError(
          err,
          options?.signal,
          timeoutSignal,
        );
        if (!classified.failoverEligible) {
          throw err;
        }
        this.breaker.recordFailure(providerId, {
          openImmediately: classified.openCircuitImmediately,
          retryAfterMs: classified.retryAfterMs,
          errorCode: classified.code,
        });
        const snap = this.breaker.getSnapshot(providerId);
        attempts.push({
          providerId,
          errorCode: classified.code,
          retryAfterMs:
            classified.retryAfterMs ??
            (snap.remainingCooldownMs > 0 ? snap.remainingCooldownMs : undefined),
        });
        this.logger.warn(
          `LLM invoke failed on '${providerId}' (${classified.code}): ${this.safeErrorSummary(classified.message)}`,
        );
      } finally {
        cleanup();
      }
    }

    throw new AiUnavailableError(attempts);
  }

  async *stream(
    messages: BaseMessage[],
    options?: RouterInvokeOptions,
  ): AsyncGenerator<RouterStreamEvent> {
    if (options?.signal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }

    const attempts: ProviderAttemptFailure[] = [];
    let attemptIndex = 0;

    const attemptOrder = this.resolveAttemptOrder(options?.preferredProvider);
    for (let orderIdx = 0; orderIdx < attemptOrder.length; orderIdx += 1) {
      const providerId = attemptOrder[orderIdx]!;
      const entry = this.providers.get(providerId);
      if (!entry) continue;

      if (!this.breaker.canAttempt(providerId)) {
        const snap = this.breaker.getSnapshot(providerId);
        attempts.push({
          providerId,
          errorCode: 'CIRCUIT_OPEN',
          lastErrorCode: snap.lastErrorCode ?? undefined,
          retryAfterMs:
            snap.remainingCooldownMs > 0 ? snap.remainingCooldownMs : undefined,
        });
        continue;
      }

      const failoverOccurred = attemptIndex > 0;
      attemptIndex += 1;

      const hasRemainingBackup = attemptOrder
        .slice(orderIdx + 1)
        .some((id) => this.providers.has(id) && this.breaker.canAttempt(id));
      const effectiveTimeoutMs = hasRemainingBackup
        ? Math.min(this.config.timeoutMs, 12_000)
        : this.config.timeoutMs;

      const { timeoutSignal, combinedSignal, cleanup } = buildCombinedSignal(
        effectiveTimeoutMs,
        options?.signal,
      );

      let emittedAnyDelta = false;
      let assembledChunk: AIMessageChunk | null = null;
      let fallbackText = '';
      let fallbackToolCalls: ToolCall[] = [];
      let iterable: AsyncIterable<AIMessageChunk> | null = null;

      try {
        const model = prepareModel(entry, options);
        iterable = await model.stream(messages, {
          signal: combinedSignal,
        });

        for await (const chunk of iterable) {
          if (
            chunk &&
            typeof (chunk as Partial<AIMessageChunk>).concat === 'function'
          ) {
            assembledChunk = assembledChunk
              ? assembledChunk.concat(chunk)
              : chunk;
          } else {
            const chunkToolCalls = readToolCalls(chunk);
            if (chunkToolCalls.length > 0) {
              fallbackToolCalls = chunkToolCalls;
            }
          }

          const deltaText = extractMessageText(chunk?.content);
          if (deltaText.length > 0) {
            emittedAnyDelta = true;
            fallbackText += deltaText;
            yield {
              type: 'delta',
              text: deltaText,
              providerUsed: providerId,
              failoverOccurred,
            };
          }
        }

        this.breaker.recordSuccess(providerId);

        const finalMessage = assembledChunk
          ? new AIMessage({
              content: assembledChunk.content,
              tool_calls: readToolCalls(assembledChunk),
              additional_kwargs: assembledChunk.additional_kwargs,
              response_metadata: assembledChunk.response_metadata,
              usage_metadata: assembledChunk.usage_metadata,
            })
          : new AIMessage({
              content: fallbackText,
              tool_calls: fallbackToolCalls,
            });

        const fullText = extractMessageText(finalMessage.content);
        const toolCalls = readToolCalls(finalMessage);
        const tokenUsage = extractTokenUsage(assembledChunk ?? finalMessage);

        yield {
          type: 'final',
          message: finalMessage,
          text: fullText,
          toolCalls,
          providerUsed: providerId,
          modelName: entry.modelName,
          failoverOccurred,
          ...(tokenUsage ? { tokenUsage } : {}),
        };
        return;
      } catch (err) {
        const classified = classifyLlmError(
          err,
          options?.signal,
          timeoutSignal,
        );
        if (!classified.failoverEligible) {
          throw err;
        }

        this.breaker.recordFailure(providerId, {
          openImmediately: classified.openCircuitImmediately,
          retryAfterMs: classified.retryAfterMs,
          errorCode: classified.code,
        });
        const snap = this.breaker.getSnapshot(providerId);
        this.logger.warn(
          `LLM stream failed on '${providerId}' (${classified.code}, emittedDelta=${emittedAnyDelta}): ${this.safeErrorSummary(classified.message)}`,
        );

        if (emittedAnyDelta) {
          throw new AiStreamInterruptedError(
            providerId,
            'Phản hồi của Trợ lý LOCA bị ngắt giữa chừng. Vui lòng thử lại sau ít phút.',
            err,
          );
        }

        attempts.push({
          providerId,
          errorCode: classified.code,
          retryAfterMs:
            classified.retryAfterMs ??
            (snap.remainingCooldownMs > 0 ? snap.remainingCooldownMs : undefined),
        });
      } finally {
        cleanup();
        if (iterable) {
          const iter = iterable as Partial<AsyncIterator<unknown>>;
          if (typeof iter.return === 'function') {
            void Promise.resolve(iter.return()).catch(() => {});
          }
        }
      }
    }

    throw new AiUnavailableError(attempts);
  }

  getStatus(): LlmRouterStatus {
    return {
      enabled: this.config.enabled,
      providerOrder: [...this.config.providerOrder],
      providers: this.config.providerOrder.map((id) => {
        const entry = this.providers.get(id);
        return {
          id,
          configured: Boolean(entry),
          providerType: entry?.providerType ?? null,
          modelName: entry?.modelName ?? null,
          circuit: this.breaker.getSnapshot(id),
        };
      }),
    };
  }
}
