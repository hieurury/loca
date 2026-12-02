import type { AiProviderId } from '../ai.config.js';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitSnapshot {
  state: CircuitState;
  consecutiveFailures: number;
  openUntil: number | null;
  remainingCooldownMs: number;
  lastErrorCode: string | null;
  lastFailureAt: number | null;
}

export interface CircuitFailureInput {
  openImmediately: boolean;
  retryAfterMs?: number;
  errorCode: string;
}

interface InternalCircuitEntry {
  state: CircuitState;
  consecutiveFailures: number;
  openUntil: number | null;
  probeInFlight: boolean;
  lastErrorCode: string | null;
  lastFailureAt: number | null;
}

export class ProviderCircuitBreaker {
  private readonly cooldownMs: number;
  private readonly failureThreshold: number;
  private readonly now: () => number;
  private readonly entries = new Map<AiProviderId, InternalCircuitEntry>();

  constructor(options: {
    cooldownMs: number;
    failureThreshold?: number;
    now?: () => number;
  }) {
    this.cooldownMs = Math.max(1_000, options.cooldownMs);
    this.failureThreshold = Math.max(1, options.failureThreshold ?? 2);
    this.now = options.now ?? (() => Date.now());
  }

  private getOrCreate(id: AiProviderId): InternalCircuitEntry {
    let entry = this.entries.get(id);
    if (!entry) {
      entry = {
        state: 'CLOSED',
        consecutiveFailures: 0,
        openUntil: null,
        probeInFlight: false,
        lastErrorCode: null,
        lastFailureAt: null,
      };
      this.entries.set(id, entry);
    }
    return entry;
  }

  canAttempt(id: AiProviderId): boolean {
    const entry = this.getOrCreate(id);
    if (entry.state === 'CLOSED') return true;
    const current = this.now();
    if (entry.state === 'OPEN') {
      if (entry.openUntil !== null && current >= entry.openUntil) {
        entry.state = 'HALF_OPEN';
        entry.probeInFlight = true;
        return true;
      }
      return false;
    }
    // HALF_OPEN: allow only a single probe concurrently.
    if (!entry.probeInFlight) {
      entry.probeInFlight = true;
      return true;
    }
    return false;
  }

  recordSuccess(id: AiProviderId): void {
    const entry = this.getOrCreate(id);
    entry.state = 'CLOSED';
    entry.consecutiveFailures = 0;
    entry.openUntil = null;
    entry.probeInFlight = false;
    entry.lastErrorCode = null;
  }

  recordFailure(id: AiProviderId, failure: CircuitFailureInput): void {
    const entry = this.getOrCreate(id);
    const current = this.now();
    const wasHalfOpen = entry.state === 'HALF_OPEN';
    entry.consecutiveFailures += 1;
    entry.lastFailureAt = current;
    entry.lastErrorCode = failure.errorCode;

    if (
      wasHalfOpen ||
      failure.openImmediately ||
      entry.consecutiveFailures >= this.failureThreshold
    ) {
      const waitMs = Math.max(this.cooldownMs, failure.retryAfterMs ?? 0);
      entry.state = 'OPEN';
      entry.openUntil = current + waitMs;
      entry.probeInFlight = false;
    }
  }

  getSnapshot(id: AiProviderId): CircuitSnapshot {
    const entry = this.entries.get(id);
    if (!entry) {
      return {
        state: 'CLOSED',
        consecutiveFailures: 0,
        openUntil: null,
        remainingCooldownMs: 0,
        lastErrorCode: null,
        lastFailureAt: null,
      };
    }
    const current = this.now();
    if (
      entry.state === 'OPEN' &&
      entry.openUntil !== null &&
      current >= entry.openUntil
    ) {
      return {
        state: 'HALF_OPEN',
        consecutiveFailures: entry.consecutiveFailures,
        openUntil: entry.openUntil,
        remainingCooldownMs: 0,
        lastErrorCode: entry.lastErrorCode,
        lastFailureAt: entry.lastFailureAt,
      };
    }
    return {
      state: entry.state,
      consecutiveFailures: entry.consecutiveFailures,
      openUntil: entry.openUntil,
      remainingCooldownMs:
        entry.state === 'OPEN' && entry.openUntil !== null
          ? Math.max(0, entry.openUntil - current)
          : 0,
      lastErrorCode: entry.lastErrorCode,
      lastFailureAt: entry.lastFailureAt,
    };
  }
}
