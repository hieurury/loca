import { Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type AiUsageStatus =
  | 'success'
  | 'out_of_scope'
  | 'rate_limited'
  | 'unavailable'
  | 'interrupted'
  | 'error'
  | 'aborted';

export interface RecordAiUsageInput {
  actorType: 'guest' | 'user';
  userId?: string | null;
  channel: 'chat' | 'stream';
  question: string;
  status: AiUsageStatus;
  providerUsed?: string | null;
  modelName?: string | null;
  failoverOccurred?: boolean;
  retrievalMode?: string | null;
  stepsUsed?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  tokenEstimated?: boolean;
  durationMs?: number;
  errorCode?: string | null;
}

export interface AiAnalyticsSummary {
  totalRequests: number;
  successRequests: number;
  outOfScopeRequests: number;
  errorRequests: number;
  successRate: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  avgTokensPerRequest: number;
  avgDurationMs: number;
  failoverCount: number;
  uniqueUsers: number;
  guestRequests: number;
  userRequests: number;
}

export interface AiDailyMetric {
  date: string;
  requests: number;
  successRequests: number;
  errorRequests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgDurationMs: number;
}

export interface AiHourlyMetric {
  hour: number;
  requests: number;
  totalTokens: number;
}

export interface AiTopQuestionItem {
  question: string;
  normalizedQuestion: string;
  count: number;
  avgTokens: number;
  successRate: number;
  lastAskedAt: string;
}

export interface AiProviderBreakdownItem {
  provider: string;
  modelName: string | null;
  requests: number;
  totalTokens: number;
  avgDurationMs: number;
}

export interface AiStatusBreakdownItem {
  status: string;
  count: number;
}

export interface AiRecentLogItem {
  id: string;
  createdAt: string;
  actorType: string;
  question: string;
  status: string;
  providerUsed: string | null;
  modelName: string | null;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  tokenEstimated: boolean;
  durationMs: number;
  stepsUsed: number;
  failoverOccurred: boolean;
  errorCode: string | null;
}

export interface AiAdminAnalyticsResponse {
  schemaReady: boolean;
  days: number;
  timeZone: 'Asia/Ho_Chi_Minh';
  generatedAt: string;
  summary: AiAnalyticsSummary;
  daily: AiDailyMetric[];
  hourlyDistribution: AiHourlyMetric[];
  topQuestions: AiTopQuestionItem[];
  byProvider: AiProviderBreakdownItem[];
  byStatus: AiStatusBreakdownItem[];
  recentLogs: AiRecentLogItem[];
}

const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const MAX_QUESTION_CHARS = 500;
const SCHEMA_NEGATIVE_CACHE_MS = 10_000;

export function sanitizeQuestionText(raw: string): string {
  const collapsed = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (collapsed.length <= MAX_QUESTION_CHARS) return collapsed;
  return `${collapsed.slice(0, MAX_QUESTION_CHARS - 3)}...`;
}

export function normalizeAiQuestion(raw: string): string {
  return sanitizeQuestionText(raw)
    .toLowerCase()
    .replace(/[?!.,;:…]+$/g, '')
    .trim();
}

function clampDays(raw?: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 14;
  return Math.max(1, Math.min(90, Math.round(num)));
}

function toInt(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function buildDateSeries(days: number): string[] {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const now = new Date();
  const out: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 86_400_000);
    out.push(fmt.format(d));
  }
  return out;
}

function buildEmptyHourly(): AiHourlyMetric[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    requests: 0,
    totalTokens: 0,
  }));
}

@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);
  private schemaReadyCache: boolean | null = null;
  private schemaCheckedAt = 0;

  constructor(
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async isSchemaReady(forceCheck = false): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    if (!forceCheck && this.schemaReadyCache === true) return true;
    if (
      !forceCheck &&
      this.schemaReadyCache === false &&
      Date.now() - this.schemaCheckedAt < SCHEMA_NEGATIVE_CACHE_MS
    ) {
      return false;
    }

    try {
      const rows = (await this.dataSource.query(
        `SELECT to_regclass('public.ai_usage_logs') AS tbl`,
      )) as Array<{ tbl: string | null }>;
      const ready = Boolean(rows?.[0]?.tbl);
      this.schemaReadyCache = ready;
      this.schemaCheckedAt = Date.now();
      return ready;
    } catch {
      this.schemaReadyCache = false;
      this.schemaCheckedAt = Date.now();
      return false;
    }
  }

  async recordUsage(input: RecordAiUsageInput): Promise<void> {
    try {
      if (!(await this.isSchemaReady())) return;
      const questionText = sanitizeQuestionText(input.question);
      const normalized = normalizeAiQuestion(questionText);
      if (!questionText) return;

      const inputTokens = Math.max(0, toInt(input.inputTokens));
      const outputTokens = Math.max(0, toInt(input.outputTokens));
      const totalTokens =
        Math.max(0, toInt(input.totalTokens)) || inputTokens + outputTokens;

      await this.dataSource!.query(
        `INSERT INTO public.ai_usage_logs (
          actor_type,
          user_id,
          channel,
          question_text,
          normalized_question,
          status,
          provider_used,
          model_name,
          failover_occurred,
          retrieval_mode,
          steps_used,
          input_tokens,
          output_tokens,
          total_tokens,
          token_estimated,
          duration_ms,
          error_code
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
        )`,
        [
          input.actorType,
          input.userId ?? null,
          input.channel,
          questionText,
          normalized || questionText.toLowerCase(),
          input.status,
          input.providerUsed ?? null,
          input.modelName ?? null,
          Boolean(input.failoverOccurred),
          input.retrievalMode ?? null,
          Math.max(0, toInt(input.stepsUsed)),
          inputTokens,
          outputTokens,
          totalTokens,
          Boolean(input.tokenEstimated),
          Math.max(0, toInt(input.durationMs)),
          input.errorCode ?? null,
        ],
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to record AI usage log: ${msg.slice(0, 180)}`);
    }
  }

  async getAnalytics(daysInput?: number): Promise<AiAdminAnalyticsResponse> {
    const days = clampDays(daysInput);
    const dates = buildDateSeries(days);
    const emptyDaily: AiDailyMetric[] = dates.map((date) => ({
      date,
      requests: 0,
      successRequests: 0,
      errorRequests: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      avgDurationMs: 0,
    }));

    const emptySummary: AiAnalyticsSummary = {
      totalRequests: 0,
      successRequests: 0,
      outOfScopeRequests: 0,
      errorRequests: 0,
      successRate: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalTokens: 0,
      avgTokensPerRequest: 0,
      avgDurationMs: 0,
      failoverCount: 0,
      uniqueUsers: 0,
      guestRequests: 0,
      userRequests: 0,
    };

    const schemaReady = await this.isSchemaReady(true);
    if (!schemaReady || !this.dataSource) {
      return {
        schemaReady: false,
        days,
        timeZone: TIME_ZONE,
        generatedAt: new Date().toISOString(),
        summary: emptySummary,
        daily: emptyDaily,
        hourlyDistribution: buildEmptyHourly(),
        topQuestions: [],
        byProvider: [],
        byStatus: [],
        recentLogs: [],
      };
    }

    const intervalArg = `${days - 1} days`;

    const [
      summaryRows,
      dailyRows,
      hourlyRows,
      topQuestionRows,
      providerRows,
      statusRows,
      recentRows,
    ] = await Promise.all([
      this.dataSource.query(
        `SELECT
           COUNT(*)::int AS total_requests,
           COUNT(*) FILTER (WHERE status = 'success')::int AS success_requests,
           COUNT(*) FILTER (WHERE status = 'out_of_scope')::int AS out_of_scope_requests,
           COUNT(*) FILTER (WHERE status NOT IN ('success', 'out_of_scope'))::int AS error_requests,
           COALESCE(SUM(input_tokens), 0)::bigint AS total_input_tokens,
           COALESCE(SUM(output_tokens), 0)::bigint AS total_output_tokens,
           COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
           COALESCE(ROUND(AVG(duration_ms)), 0)::int AS avg_duration_ms,
           COUNT(*) FILTER (WHERE failover_occurred)::int AS failover_count,
           COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL)::int AS unique_users,
           COUNT(*) FILTER (WHERE actor_type = 'guest')::int AS guest_requests,
           COUNT(*) FILTER (WHERE actor_type = 'user')::int AS user_requests
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           TO_CHAR((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS date,
           COUNT(*)::int AS requests,
           COUNT(*) FILTER (WHERE status = 'success')::int AS success_requests,
           COUNT(*) FILTER (WHERE status NOT IN ('success', 'out_of_scope'))::int AS error_requests,
           COALESCE(SUM(input_tokens), 0)::bigint AS input_tokens,
           COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
           COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
           COALESCE(ROUND(AVG(duration_ms)), 0)::int AS avg_duration_ms
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)
         GROUP BY 1
         ORDER BY 1 ASC`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           EXTRACT(HOUR FROM (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour,
           COUNT(*)::int AS requests,
           COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)
         GROUP BY 1
         ORDER BY 1 ASC`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           normalized_question,
           (ARRAY_AGG(question_text ORDER BY created_at DESC))[1] AS sample_question,
           COUNT(*)::int AS count,
           COALESCE(ROUND(AVG(total_tokens)), 0)::int AS avg_tokens,
           COUNT(*) FILTER (WHERE status = 'success')::int AS success_count,
           MAX(created_at) AS last_asked_at
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)
           AND normalized_question <> ''
         GROUP BY normalized_question
         ORDER BY count DESC, last_asked_at DESC
         LIMIT 10`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           COALESCE(provider_used, 'none') AS provider,
           model_name,
           COUNT(*)::int AS requests,
           COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
           COALESCE(ROUND(AVG(duration_ms)), 0)::int AS avg_duration_ms
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)
         GROUP BY 1, 2
         ORDER BY requests DESC`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           status,
           COUNT(*)::int AS count
         FROM public.ai_usage_logs
         WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::interval)
         GROUP BY 1
         ORDER BY count DESC`,
        [intervalArg],
      ),
      this.dataSource.query(
        `SELECT
           id,
           created_at,
           actor_type,
           question_text,
           status,
           provider_used,
           model_name,
           input_tokens,
           output_tokens,
           total_tokens,
           token_estimated,
           duration_ms,
           steps_used,
           failover_occurred,
           error_code
         FROM public.ai_usage_logs
         ORDER BY created_at DESC
         LIMIT 20`,
      ),
    ]);

    const s = (summaryRows?.[0] ?? {}) as Record<string, unknown>;
    const totalRequests = toInt(s.total_requests);
    const successRequests = toInt(s.success_requests);
    const totalTokens = toInt(s.total_tokens);

    const summary: AiAnalyticsSummary = {
      totalRequests,
      successRequests,
      outOfScopeRequests: toInt(s.out_of_scope_requests),
      errorRequests: toInt(s.error_requests),
      successRate:
        totalRequests > 0
          ? Math.round((successRequests / totalRequests) * 1000) / 10
          : 0,
      totalInputTokens: toInt(s.total_input_tokens),
      totalOutputTokens: toInt(s.total_output_tokens),
      totalTokens,
      avgTokensPerRequest:
        totalRequests > 0 ? Math.round(totalTokens / totalRequests) : 0,
      avgDurationMs: toInt(s.avg_duration_ms),
      failoverCount: toInt(s.failover_count),
      uniqueUsers: toInt(s.unique_users),
      guestRequests: toInt(s.guest_requests),
      userRequests: toInt(s.user_requests),
    };

    const dailyMap = new Map<string, AiDailyMetric>();
    for (const row of dailyRows as Array<Record<string, unknown>>) {
      const date = String(row.date ?? '');
      if (!date) continue;
      dailyMap.set(date, {
        date,
        requests: toInt(row.requests),
        successRequests: toInt(row.success_requests),
        errorRequests: toInt(row.error_requests),
        inputTokens: toInt(row.input_tokens),
        outputTokens: toInt(row.output_tokens),
        totalTokens: toInt(row.total_tokens),
        avgDurationMs: toInt(row.avg_duration_ms),
      });
    }
    const daily = emptyDaily.map((slot) => dailyMap.get(slot.date) ?? slot);

    const hourly = buildEmptyHourly();
    for (const row of hourlyRows as Array<Record<string, unknown>>) {
      const h = toInt(row.hour);
      if (h >= 0 && h < 24) {
        hourly[h] = {
          hour: h,
          requests: toInt(row.requests),
          totalTokens: toInt(row.total_tokens),
        };
      }
    }

    const topQuestions: AiTopQuestionItem[] = (
      topQuestionRows as Array<Record<string, unknown>>
    ).map((row) => {
      const count = toInt(row.count);
      const successCount = toInt(row.success_count);
      return {
        question: String(row.sample_question ?? row.normalized_question ?? ''),
        normalizedQuestion: String(row.normalized_question ?? ''),
        count,
        avgTokens: toInt(row.avg_tokens),
        successRate:
          count > 0 ? Math.round((successCount / count) * 1000) / 10 : 0,
        lastAskedAt:
          row.last_asked_at instanceof Date
            ? row.last_asked_at.toISOString()
            : String(row.last_asked_at ?? ''),
      };
    });

    const byProvider: AiProviderBreakdownItem[] = (
      providerRows as Array<Record<string, unknown>>
    ).map((row) => ({
      provider: String(row.provider ?? 'none'),
      modelName: row.model_name ? String(row.model_name) : null,
      requests: toInt(row.requests),
      totalTokens: toInt(row.total_tokens),
      avgDurationMs: toInt(row.avg_duration_ms),
    }));

    const byStatus: AiStatusBreakdownItem[] = (
      statusRows as Array<Record<string, unknown>>
    ).map((row) => ({
      status: String(row.status ?? 'unknown'),
      count: toInt(row.count),
    }));

    const recentLogs: AiRecentLogItem[] = (
      recentRows as Array<Record<string, unknown>>
    ).map((row) => ({
      id: String(row.id ?? ''),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at ?? ''),
      actorType: String(row.actor_type ?? 'guest'),
      question: String(row.question_text ?? ''),
      status: String(row.status ?? 'unknown'),
      providerUsed: row.provider_used ? String(row.provider_used) : null,
      modelName: row.model_name ? String(row.model_name) : null,
      inputTokens: toInt(row.input_tokens),
      outputTokens: toInt(row.output_tokens),
      totalTokens: toInt(row.total_tokens),
      tokenEstimated: Boolean(row.token_estimated),
      durationMs: toInt(row.duration_ms),
      stepsUsed: toInt(row.steps_used),
      failoverOccurred: Boolean(row.failover_occurred),
      errorCode: row.error_code ? String(row.error_code) : null,
    }));

    return {
      schemaReady: true,
      days,
      timeZone: TIME_ZONE,
      generatedAt: new Date().toISOString(),
      summary,
      daily,
      hourlyDistribution: hourly,
      topQuestions,
      byProvider,
      byStatus,
      recentLogs,
    };
  }
}
