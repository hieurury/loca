import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { OpenAIEmbeddings } from '@langchain/openai';
import {
  type AiConfig,
  type AiProviderId,
  isPlaceholderSecret,
  loadAiConfig,
  redactAiSecrets,
} from '../ai.config.js';
import { AI_CONFIG_TOKEN } from '../ai.dto.js';
import {
  type CircuitSnapshot,
  classifyLlmError,
  ProviderCircuitBreaker,
} from '../providers/index.js';
import { normalizeVector } from './rag-document.builder.js';

export interface EmbeddingClientLike {
  embedQuery(text: string): Promise<number[]>;
  embedDocuments(documents: string[]): Promise<number[][]>;
}

export interface ActiveEmbeddingProfile {
  providerId: AiProviderId;
  providerType: 'gemini' | 'openai_compatible';
  modelName: string;
  dimensions: number;
}

export interface EmbeddingStatusSnapshot {
  configured: boolean;
  providerId: AiProviderId | null;
  providerType: 'gemini' | 'openai_compatible' | null;
  modelName: string | null;
  dimensions: number;
  circuit: CircuitSnapshot | null;
}

export interface EmbeddingServiceDeps {
  config?: AiConfig;
  clientFactory?: (profile: ActiveEmbeddingProfile, cfg: AiConfig) => EmbeddingClientLike;
  now?: () => number;
}

function selectSingleConsistentProfile(
  config: AiConfig,
): ActiveEmbeddingProfile | null {
  for (const id of config.providerOrder) {
    if (id === 'gemini') {
      const apiKey = config.gemini.apiKey.trim();
      const model = config.gemini.embeddingModel.trim();
      if (!isPlaceholderSecret(apiKey) && model.length > 0) {
        return {
          providerId: 'gemini',
          providerType: 'gemini',
          modelName: model,
          dimensions: config.embeddingDimensions,
        };
      }
    }

    if (id === 'fallback') {
      const fb = config.fallback;
      const model = fb.embeddingModel.trim();
      if (fb.configured && model.length > 0) {
        return {
          providerId: 'fallback',
          providerType: fb.type,
          modelName: model,
          dimensions: config.embeddingDimensions,
        };
      }
    }
  }
  return null;
}

function defaultClientFactory(
  profile: ActiveEmbeddingProfile,
  config: AiConfig,
): EmbeddingClientLike {
  if (profile.providerType === 'gemini') {
    const apiKey =
      profile.providerId === 'gemini'
        ? config.gemini.apiKey
        : config.fallback.apiKey;
    return new GoogleGenerativeAIEmbeddings({
      apiKey,
      model: profile.modelName,
      outputDimensionality: profile.dimensions,
    });
  }

  return new OpenAIEmbeddings({
    apiKey: config.fallback.apiKey,
    model: profile.modelName,
    dimensions: profile.dimensions,
    timeout: Math.min(config.timeoutMs, 10_000),
    configuration: {
      ...(config.fallback.baseUrl ? { baseURL: config.fallback.baseUrl } : {}),
      ...(Object.keys(config.fallback.extraHeaders).length > 0
        ? { defaultHeaders: config.fallback.extraHeaders }
        : {}),
    },
  });
}

async function runWithAbortTimeout<T>(
  promise: Promise<T>,
  timeoutSignal: AbortSignal,
  userSignal?: AbortSignal,
): Promise<T> {
  if (userSignal?.aborted) {
    throw new DOMException('Request aborted', 'AbortError');
  }
  if (timeoutSignal.aborted) {
    throw timeoutSignal.reason ?? new DOMException('Embedding timeout', 'TimeoutError');
  }

  return new Promise<T>((resolve, reject) => {
    const onTimeoutAbort = () => {
      cleanup();
      reject(
        timeoutSignal.reason ?? new DOMException('Embedding timeout', 'TimeoutError'),
      );
    };
    const onUserAbort = () => {
      cleanup();
      reject(new DOMException('Request aborted', 'AbortError'));
    };
    const cleanup = () => {
      timeoutSignal.removeEventListener('abort', onTimeoutAbort);
      userSignal?.removeEventListener('abort', onUserAbort);
    };

    timeoutSignal.addEventListener('abort', onTimeoutAbort, { once: true });
    userSignal?.addEventListener('abort', onUserAbort, { once: true });

    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (err) => {
        cleanup();
        reject(err);
      },
    );
  });
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly config: AiConfig;
  private readonly profile: ActiveEmbeddingProfile | null;
  private readonly breaker: ProviderCircuitBreaker;
  private readonly clientFactory: (
    profile: ActiveEmbeddingProfile,
    cfg: AiConfig,
  ) => EmbeddingClientLike;
  private cachedClient: EmbeddingClientLike | null = null;

  constructor(
    @Optional()
    @Inject(AI_CONFIG_TOKEN)
    configOrDeps?: AiConfig | EmbeddingServiceDeps,
  ) {
    const isDepsObject =
      configOrDeps &&
      typeof configOrDeps === 'object' &&
      ('config' in configOrDeps ||
        'clientFactory' in configOrDeps ||
        'now' in configOrDeps);
    const deps = isDepsObject ? (configOrDeps as EmbeddingServiceDeps) : undefined;
    const injectedConfig =
      configOrDeps && !isDepsObject ? (configOrDeps as AiConfig) : undefined;

    this.config = deps?.config ?? injectedConfig ?? loadAiConfig();
    this.profile = selectSingleConsistentProfile(this.config);
    this.breaker = new ProviderCircuitBreaker({
      cooldownMs: this.config.circuitCooldownMs,
      failureThreshold: 2,
      now: deps?.now,
    });
    this.clientFactory = deps?.clientFactory ?? defaultClientFactory;
  }

  getActiveProfile(): ActiveEmbeddingProfile | null {
    return this.profile ? { ...this.profile } : null;
  }

  getStatus(): EmbeddingStatusSnapshot {
    if (!this.profile) {
      return {
        configured: false,
        providerId: null,
        providerType: null,
        modelName: null,
        dimensions: this.config.embeddingDimensions,
        circuit: null,
      };
    }

    return {
      configured: true,
      providerId: this.profile.providerId,
      providerType: this.profile.providerType,
      modelName: this.profile.modelName,
      dimensions: this.profile.dimensions,
      circuit: this.breaker.getSnapshot(this.profile.providerId),
    };
  }

  private getClient(): {
    profile: ActiveEmbeddingProfile;
    client: EmbeddingClientLike;
  } {
    if (!this.profile) {
      throw new Error('Embedding provider chưa được cấu hình hợp lệ.');
    }
    if (!this.breaker.canAttempt(this.profile.providerId)) {
      throw new Error(
        `Embedding circuit breaker đang OPEN cho '${this.profile.providerId}'.`,
      );
    }
    if (!this.cachedClient) {
      this.cachedClient = this.clientFactory(this.profile, this.config);
    }
    return { profile: this.profile, client: this.cachedClient };
  }

  async embedQuery(text: string, signal?: AbortSignal): Promise<number[]> {
    const cleaned = text.trim();
    if (!cleaned) {
      throw new Error('Chuỗi truy vấn embedding không được rỗng.');
    }
    const { profile, client } = this.getClient();
    const timeoutSignal = AbortSignal.timeout(
      Math.min(this.config.timeoutMs, 10_000),
    );

    try {
      const vector = await runWithAbortTimeout(
        client.embedQuery(cleaned),
        timeoutSignal,
        signal,
      );
      if (vector.length !== profile.dimensions) {
        throw new Error(
          `Số chiều embedding không khớp: nhận ${vector.length}, kỳ vọng ${profile.dimensions}.`,
        );
      }
      const normalized = normalizeVector(vector);
      this.breaker.recordSuccess(profile.providerId);
      return normalized;
    } catch (err) {
      const classified = classifyLlmError(err, signal, timeoutSignal);
      if (classified.failoverEligible) {
        this.breaker.recordFailure(profile.providerId, {
          openImmediately: classified.openCircuitImmediately,
          retryAfterMs: classified.retryAfterMs,
          errorCode: classified.code,
        });
        this.logger.warn(
          `Embedding query failed (${classified.code}): ${redactAiSecrets(classified.message, this.config).slice(0, 200)}`,
        );
      }
      throw err;
    }
  }

  async embedDocuments(
    texts: string[],
    signal?: AbortSignal,
  ): Promise<number[][]> {
    if (texts.length === 0) return [];
    const cleaned = texts.map((t) => t.trim() || ' ');
    const { profile, client } = this.getClient();
    const timeoutSignal = AbortSignal.timeout(
      Math.max(10_000, this.config.timeoutMs),
    );

    try {
      const vectors = await runWithAbortTimeout(
        client.embedDocuments(cleaned),
        timeoutSignal,
        signal,
      );
      if (!Array.isArray(vectors) || vectors.length !== cleaned.length) {
        throw new Error('Số lượng vector trả về không khớp tài liệu đầu vào.');
      }
      const normalized = vectors.map((vec) => {
        if (!Array.isArray(vec) || vec.length !== profile.dimensions) {
          throw new Error(
            `Số chiều embedding tài liệu không khớp: nhận ${Array.isArray(vec) ? vec.length : 0}, kỳ vọng ${profile.dimensions}.`,
          );
        }
        return normalizeVector(vec);
      });
      this.breaker.recordSuccess(profile.providerId);
      return normalized;
    } catch (err) {
      const classified = classifyLlmError(err, signal, timeoutSignal);
      if (classified.failoverEligible) {
        this.breaker.recordFailure(profile.providerId, {
          openImmediately: classified.openCircuitImmediately,
          retryAfterMs: classified.retryAfterMs,
          errorCode: classified.code,
        });
        this.logger.warn(
          `Embedding batch failed (${classified.code}): ${redactAiSecrets(classified.message, this.config).slice(0, 200)}`,
        );
      }
      throw err;
    }
  }
}
