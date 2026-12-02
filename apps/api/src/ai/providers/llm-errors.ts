import type { AiProviderId } from '../ai.config.js';

export type LlmErrorCode =
  | 'ABORTED'
  | 'BAD_REQUEST'
  | 'RATE_LIMIT'
  | 'AUTH_ERROR'
  | 'TIMEOUT'
  | 'UPSTREAM_5XX'
  | 'NETWORK'
  | 'UNKNOWN';

export interface ClassifiedLlmError {
  code: LlmErrorCode;
  status?: number;
  failoverEligible: boolean;
  openCircuitImmediately: boolean;
  retryAfterMs?: number;
  message: string;
}

export class AiStreamInterruptedError extends Error {
  readonly code = 'STREAM_INTERRUPTED' as const;
  readonly retryable = true as const;
  readonly providerId: AiProviderId;

  constructor(providerId: AiProviderId, message: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'AiStreamInterruptedError';
    this.providerId = providerId;
  }
}

export interface ProviderAttemptFailure {
  providerId: AiProviderId;
  errorCode: string;
  lastErrorCode?: string;
  retryAfterMs?: number;
}

function isRateLimitAttempt(attempt: ProviderAttemptFailure): boolean {
  return (
    attempt.errorCode === 'RATE_LIMIT' ||
    (attempt.errorCode === 'CIRCUIT_OPEN' &&
      attempt.lastErrorCode === 'RATE_LIMIT')
  );
}

export class AiUnavailableError extends Error {
  readonly code = 'AI_UNAVAILABLE' as const;
  readonly reason: 'RATE_LIMITED' | 'UNAVAILABLE';
  readonly retryAfterSeconds?: number;
  readonly attempts: ProviderAttemptFailure[];

  constructor(attempts: ProviderAttemptFailure[], message?: string) {
    const rateLimited =
      attempts.length > 0 && attempts.every(isRateLimitAttempt);
    const positiveDelays = attempts
      .map((a) => a.retryAfterMs)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    const retryAfterSeconds =
      positiveDelays.length > 0
        ? Math.max(1, Math.ceil(Math.min(...positiveDelays) / 1000))
        : rateLimited
          ? 60
          : undefined;

    super(
      message ??
        (rateLimited
          ? 'Các nguồn AI hiện tạm đạt giới hạn lượt xử lý và đang hồi phục.'
          : 'Các nguồn AI hiện không khả dụng hoặc chưa được cấu hình hợp lệ.'),
    );
    this.name = 'AiUnavailableError';
    this.reason = rateLimited ? 'RATE_LIMITED' : 'UNAVAILABLE';
    this.retryAfterSeconds = retryAfterSeconds;
    this.attempts = attempts;
  }
}

function readNumericStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  for (const candidate of [
    e.status,
    e.statusCode,
    (e.response as Record<string, unknown> | undefined)?.status,
    (e.cause as Record<string, unknown> | undefined)?.status,
    (e.cause as Record<string, unknown> | undefined)?.statusCode,
  ]) {
    if (typeof candidate === 'number' && Number.isInteger(candidate)) {
      return candidate;
    }
  }
  const msg = typeof e.message === 'string' ? e.message : '';
  const match = /\[(\d{3})\s+[^\]]*\]|\bHTTP\s+(\d{3})\b/i.exec(msg);
  if (match) {
    const code = Number.parseInt(match[1] ?? match[2], 10);
    if (Number.isInteger(code) && code >= 400 && code <= 599) return code;
  }
  return undefined;
}

const MAX_RETRY_AFTER_MS = 600_000;

function readRetryAfterFromMessage(message: string): number | undefined {
  if (!message) return undefined;
  const match =
    /(?:please\s+retry\s+(?:in|after)|retry\s+(?:in|after)|retryDelay["']?\s*[:=]\s*["']?)\s*(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?)/i.exec(
      message,
    );
  if (!match) return undefined;
  const value = Number.parseFloat(match[1]!);
  const unit = match[2]!.toLowerCase();
  if (!Number.isFinite(value) || value < 0) return undefined;
  let ms = value * 1000;
  if (unit.startsWith('ms') || unit.startsWith('milli')) {
    ms = value;
  } else if (unit.startsWith('m')) {
    ms = value * 60_000;
  }
  return Math.min(MAX_RETRY_AFTER_MS, Math.ceil(ms));
}

function readRetryAfterMs(err: unknown, message = ''): number | undefined {
  const fromMessage = readRetryAfterFromMessage(message);
  if (!err || typeof err !== 'object') return fromMessage;
  const e = err as Record<string, unknown>;
  const headers =
    e.headers ?? (e.response as Record<string, unknown> | undefined)?.headers;
  if (!headers || typeof headers !== 'object') return fromMessage;

  let raw: string | null | undefined;
  const maybeHeaders = headers as { get?: (name: string) => string | null };
  if (typeof maybeHeaders.get === 'function') {
    raw = maybeHeaders.get('retry-after') ?? maybeHeaders.get('Retry-After');
  } else {
    const obj = headers as Record<string, unknown>;
    const key = Object.keys(obj).find((k) => k.toLowerCase() === 'retry-after');
    if (key && (typeof obj[key] === 'string' || typeof obj[key] === 'number')) {
      raw = String(obj[key]);
    }
  }
  if (!raw) return fromMessage;
  const seconds = Number(raw.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.ceil(seconds * 1000));
  }
  const timestamp = Date.parse(raw);
  if (Number.isFinite(timestamp)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, timestamp - Date.now()));
  }
  return fromMessage;
}

function readErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const e = err as Record<string, unknown>;
  const direct = typeof e.code === 'string' ? e.code : '';
  const causeCode =
    typeof (e.cause as Record<string, unknown> | undefined)?.code === 'string'
      ? ((e.cause as Record<string, unknown>).code as string)
      : '';
  return direct || causeCode;
}

export function classifyLlmError(
  err: unknown,
  userSignal?: AbortSignal,
  timeoutSignal?: AbortSignal,
): ClassifiedLlmError {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unknown LLM error';
  const name = err instanceof Error ? err.name : '';
  const errCode = readErrorCode(err);

  if (userSignal?.aborted) {
    return {
      code: 'ABORTED',
      failoverEligible: false,
      openCircuitImmediately: false,
      message,
    };
  }

  if (
    timeoutSignal?.aborted ||
    name === 'TimeoutError' ||
    errCode === 'ETIMEDOUT' ||
    errCode === 'UND_ERR_HEADERS_TIMEOUT' ||
    errCode === 'UND_ERR_BODY_TIMEOUT' ||
    /\b(timeout|timed out)\b/i.test(message)
  ) {
    return {
      code: 'TIMEOUT',
      failoverEligible: true,
      openCircuitImmediately: false,
      message,
    };
  }

  if (name === 'AbortError' || errCode === 'ABORT_ERR') {
    return {
      code: 'ABORTED',
      failoverEligible: false,
      openCircuitImmediately: false,
      message,
    };
  }

  const status = readNumericStatus(err);
  if (
    status === 429 ||
    /\b(?:RESOURCE_EXHAUSTED|too many requests|quota exceeded|rate[ _-]?limit)\b/i.test(
      message,
    )
  ) {
    return {
      code: 'RATE_LIMIT',
      status: status ?? 429,
      failoverEligible: true,
      openCircuitImmediately: true,
      retryAfterMs: readRetryAfterMs(err, message),
      message,
    };
  }

  if (status === 401 || status === 403) {
    return {
      code: 'AUTH_ERROR',
      status,
      failoverEligible: true,
      openCircuitImmediately: true,
      message,
    };
  }

  if (status === 400 || status === 422) {
    return {
      code: 'BAD_REQUEST',
      status,
      failoverEligible: false,
      openCircuitImmediately: false,
      message,
    };
  }

  if (status !== undefined && status >= 500 && status <= 599) {
    return {
      code: 'UPSTREAM_5XX',
      status,
      failoverEligible: true,
      openCircuitImmediately: false,
      message,
    };
  }

  if (
    ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EHOSTUNREACH', 'EAI_AGAIN'].includes(
      errCode,
    ) ||
    errCode.startsWith('UND_ERR_') ||
    /fetch failed|network|socket hang up/i.test(message)
  ) {
    return {
      code: 'NETWORK',
      failoverEligible: true,
      openCircuitImmediately: false,
      message,
    };
  }

  return {
    code: 'UNKNOWN',
    status,
    failoverEligible: true,
    openCircuitImmediately: false,
    message,
  };
}
