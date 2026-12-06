import { adminApi } from './api'

export interface AiProviderCircuitSnapshot {
  state: 'closed' | 'open' | 'half_open'
  consecutiveFailures: number
  lastErrorCode: string | null
  remainingCooldownMs: number
}

export interface AiProviderStatusEntry {
  id: string
  configured: boolean
  providerType: string | null
  modelName: string | null
  circuit: AiProviderCircuitSnapshot
}

export interface AiRagStatusSnapshot {
  schemaReady: boolean
  hasPgVector: boolean
  hasDocumentsTable: boolean
  reindexing?: boolean
  embedding: {
    configured: boolean
    providerId?: string | null
    modelName?: string | null
    dimensions: number
  }
  indexedCounts?: {
    tourism: number
    service: number
    total: number
  }
  lastReindex?: {
    completedAt?: string
    scanned?: number
    indexed?: number
  } | null
}

export interface AiAdminStatusResponse {
  enabled: boolean
  hasConfiguredProvider: boolean
  providerOrder: string[]
  providers: AiProviderStatusEntry[]
  ragMode: 'hybrid_vector' | 'postgis_lexical'
  rag: AiRagStatusSnapshot | null
  limits: {
    timeoutMs: number
    maxToolSteps: number
    maxDirectionsCalls: number
    rateLimitGuestPerMin: number
    rateLimitUserPerMin: number
  }
}

export interface AiAnalyticsSummary {
  totalRequests: number
  successRequests: number
  outOfScopeRequests: number
  errorRequests: number
  successRate: number
  totalInputTokens: number
  totalOutputTokens: number
  totalTokens: number
  avgTokensPerRequest: number
  avgDurationMs: number
  failoverCount: number
  uniqueUsers: number
  guestRequests: number
  userRequests: number
}

export interface AiDailyMetric {
  date: string
  requests: number
  successRequests: number
  errorRequests: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  avgDurationMs: number
}

export interface AiHourlyMetric {
  hour: number
  requests: number
  totalTokens: number
}

export interface AiTopQuestionItem {
  question: string
  normalizedQuestion: string
  count: number
  avgTokens: number
  successRate: number
  lastAskedAt: string
}

export interface AiProviderBreakdownItem {
  provider: string
  modelName: string | null
  requests: number
  totalTokens: number
  avgDurationMs: number
}

export interface AiStatusBreakdownItem {
  status: string
  count: number
}

export interface AiRecentLogItem {
  id: string
  createdAt: string
  actorType: string
  question: string
  status: string
  providerUsed: string | null
  modelName: string | null
  inputTokens: number
  outputTokens: number
  totalTokens: number
  tokenEstimated: boolean
  durationMs: number
  stepsUsed: number
  failoverOccurred: boolean
  errorCode: string | null
}

export interface AiAdminAnalyticsResponse {
  schemaReady: boolean
  days: number
  timeZone: string
  generatedAt: string
  summary: AiAnalyticsSummary
  daily: AiDailyMetric[]
  hourlyDistribution: AiHourlyMetric[]
  topQuestions: AiTopQuestionItem[]
  byProvider: AiProviderBreakdownItem[]
  byStatus: AiStatusBreakdownItem[]
  recentLogs: AiRecentLogItem[]
}

export interface AiReindexSummary {
  sourceType: 'all' | 'tourism' | 'service'
  providerUsed: string
  modelName: string
  dimensions: number
  scanned: number
  indexed: number
  skippedUnchanged: number
  removed: number
  durationMs: number
  completedAt: string
}

export const aiAdminService = {
  getStatus(): Promise<AiAdminStatusResponse> {
    return adminApi.get<AiAdminStatusResponse>('/ai/status')
  },

  getAnalytics(days = 14): Promise<AiAdminAnalyticsResponse> {
    const q = new URLSearchParams({ days: String(days) })
    return adminApi.get<AiAdminAnalyticsResponse>(`/ai/analytics?${q}`)
  },

  triggerReindex(payload?: {
    sourceType?: 'all' | 'tourism' | 'service'
    force?: boolean
  }): Promise<AiReindexSummary> {
    return adminApi.post<AiReindexSummary>('/ai/reindex', payload ?? {})
  },
}
