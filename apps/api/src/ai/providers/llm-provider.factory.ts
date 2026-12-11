import type { BaseLanguageModelInput } from '@langchain/core/language_models/base';
import type { AIMessage, AIMessageChunk, BaseMessage } from '@langchain/core/messages';
import type { Runnable } from '@langchain/core/runnables';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import type { AiConfig, AiProviderId } from '../ai.config.js';

export type ChatToolDefinition =
  | StructuredToolInterface
  | Record<string, unknown>;

export interface ChatModelCallOptions {
  signal?: AbortSignal;
  [key: string]: unknown;
}

export interface ChatModelLike {
  invoke(
    input: BaseMessage[],
    options?: ChatModelCallOptions,
  ): Promise<AIMessage>;
  stream(
    input: BaseMessage[],
    options?: ChatModelCallOptions,
  ): Promise<AsyncIterable<AIMessageChunk>>;
  bindTools?(tools: ChatToolDefinition[]): ChatModelLike;
}

export interface ModelBuildOptions {
  temperature?: number;
}

export interface RoutedProviderEntry {
  id: AiProviderId;
  providerType: 'gemini' | 'openai_compatible';
  modelName: string;
  createModel: (options?: ModelBuildOptions) => ChatModelLike;
}

function wrapRunnable(
  runnable: Runnable<BaseLanguageModelInput, AIMessageChunk>,
  bindFn?: (tools: ChatToolDefinition[]) => ChatModelLike,
): ChatModelLike {
  return {
    invoke: (input, options) =>
      runnable.invoke(input, options) as unknown as Promise<AIMessage>,
    stream: (input, options) => runnable.stream(input, options),
    ...(bindFn ? { bindTools: bindFn } : {}),
  };
}

function hardenAsyncCaller(client: unknown): void {
  if (!client || typeof client !== 'object') return;
  const caller = (client as { caller?: Record<string, unknown> }).caller;
  if (!caller || typeof caller !== 'object') return;
  if (typeof caller.callWithRetries === 'function') {
    const origRetries = caller.callWithRetries.bind(caller) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    caller.callWithRetries = (...args: unknown[]): Promise<unknown> => {
      const promise = origRetries(...args);
      if (promise && typeof promise.catch === 'function') {
        // Prevent unhandledRejection when AbortSignal timeout races ahead inside callWithOptions.
        promise.catch(() => {});
      }
      return promise;
    };
  }
}

function hardenGeminiStream(client: unknown): void {
  if (!client || typeof client !== 'object') return;
  const innerClient = (client as { client?: Record<string, unknown> }).client;
  if (!innerClient || typeof innerClient !== 'object') return;
  if (typeof innerClient.generateContentStream === 'function') {
    const origStream = innerClient.generateContentStream.bind(innerClient) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    innerClient.generateContentStream = async (
      ...args: unknown[]
    ): Promise<unknown> => {
      const res = await origStream(...args);
      if (res && typeof res === 'object') {
        const responsePromise = (res as { response?: unknown }).response;
        if (
          responsePromise &&
          typeof (responsePromise as Promise<unknown>).catch === 'function'
        ) {
          // @google/generative-ai tees responseStream into .stream and .response;
          // LangChain only consumes .stream, leaving .response unhandled on abort/rate-limit.
          (responsePromise as Promise<unknown>).catch(() => {});
        }
      }
      return res;
    };
  }
}

function buildGeminiModel(
  apiKey: string,
  model: string,
  options?: ModelBuildOptions,
): ChatModelLike {
  const client = new ChatGoogleGenerativeAI({
    apiKey,
    model,
    temperature: options?.temperature ?? 0.2,
    maxRetries: 0,
    streaming: true,
  });
  hardenAsyncCaller(client);
  hardenGeminiStream(client);
  return wrapRunnable(client, (tools) =>
    wrapRunnable(
      client.bindTools(
        tools as Parameters<ChatGoogleGenerativeAI['bindTools']>[0],
      ),
    ),
  );
}

function buildOpenAiCompatibleModel(
  config: Pick<
    AiConfig['fallback'],
    'baseUrl' | 'apiKey' | 'model' | 'extraHeaders'
  > & {
    wireApi?: AiConfig['fallback']['wireApi'];
    store?: boolean;
  },
  timeoutMs: number,
  options?: ModelBuildOptions,
): ChatModelLike {
  const useResponsesApi = config.wireApi === 'responses';
  const store = config.store ?? true;
  const hasBaseUrl = config.baseUrl.length > 0;
  const hasHeaders = Object.keys(config.extraHeaders).length > 0;

  const client = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    temperature: options?.temperature ?? 0.2,
    timeout: timeoutMs,
    maxRetries: 0,
    useResponsesApi,
    ...(!store
      ? useResponsesApi
        ? { zdrEnabled: true }
        : { modelKwargs: { store: false } }
      : {}),
    ...(hasBaseUrl || hasHeaders
      ? {
          configuration: {
            ...(hasBaseUrl ? { baseURL: config.baseUrl } : {}),
            ...(hasHeaders ? { defaultHeaders: config.extraHeaders } : {}),
          },
        }
      : {}),
  });
  hardenAsyncCaller(client);

  return wrapRunnable(client, (tools) =>
    wrapRunnable(
      client.bindTools(tools as Parameters<ChatOpenAI['bindTools']>[0]),
    ),
  );
}

export function createConfiguredProviders(
  config: AiConfig,
): Map<AiProviderId, RoutedProviderEntry> {
  const providers = new Map<AiProviderId, RoutedProviderEntry>();

  if (config.gemini.configured) {
    providers.set('gemini', {
      id: 'gemini',
      providerType: 'gemini',
      modelName: config.gemini.model,
      createModel: (options) =>
        buildGeminiModel(config.gemini.apiKey, config.gemini.model, options),
    });
  }

  if (config.fallback.configured) {
    if (config.fallback.type === 'gemini') {
      providers.set('fallback', {
        id: 'fallback',
        providerType: 'gemini',
        modelName: config.fallback.model,
        createModel: (options) =>
          buildGeminiModel(
            config.fallback.apiKey,
            config.fallback.model,
            options,
          ),
      });
    } else {
      providers.set('fallback', {
        id: 'fallback',
        providerType: 'openai_compatible',
        modelName: config.fallback.model,
        createModel: (options) =>
          buildOpenAiCompatibleModel(
            config.fallback,
            config.timeoutMs,
            options,
          ),
      });
    }
  }

  for (const presetId of ['groq', 'cerebras', 'openrouter'] as const) {
    const preset = config[presetId];
    if (preset?.configured) {
      providers.set(presetId, {
        id: presetId,
        providerType: 'openai_compatible',
        modelName: preset.model,
        createModel: (options) =>
          buildOpenAiCompatibleModel(preset, config.timeoutMs, options),
      });
    }
  }

  return providers;
}
