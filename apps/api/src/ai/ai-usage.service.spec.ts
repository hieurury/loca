import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import {
  AiUsageService,
  normalizeAiQuestion,
  sanitizeQuestionText,
} from './ai-usage.service.js';
import { extractTokenUsage } from './providers/llm-router.service.js';

describe('AiUsageService & token usage helpers', () => {
  it('normalizes and sanitizes questions for grouping', () => {
    expect(normalizeAiQuestion('  Quán   ăn gần đây??? ')).toBe(
      'quán ăn gần đây',
    );
    expect(normalizeAiQuestion('Gợi ý lịch trình 2 ngày ở Cần Thơ.')).toBe(
      'gợi ý lịch trình 2 ngày ở cần thơ',
    );
    expect(sanitizeQuestionText('a'.repeat(600)).length).toBe(500);
  });

  it('extracts token usage from usage_metadata or response_metadata', () => {
    expect(
      extractTokenUsage({
        usage_metadata: {
          input_tokens: 120,
          output_tokens: 45,
          total_tokens: 165,
        },
      }),
    ).toEqual({ inputTokens: 120, outputTokens: 45, totalTokens: 165 });

    expect(
      extractTokenUsage({
        response_metadata: {
          usageMetadata: {
            promptTokenCount: 200,
            candidatesTokenCount: 80,
          },
        },
      }),
    ).toEqual({ inputTokens: 200, outputTokens: 80, totalTokens: 280 });

    expect(extractTokenUsage({})).toBeUndefined();
  });

  it('degrades gracefully when ai_usage_logs table does not exist', async () => {
    const query = vi.fn().mockResolvedValue([{ tbl: null }]);
    const ds = { isInitialized: true, query } as unknown as DataSource;
    const service = new AiUsageService(ds);

    const analytics = await service.getAnalytics(7);
    expect(analytics.schemaReady).toBe(false);
    expect(analytics.days).toBe(7);
    expect(analytics.daily).toHaveLength(7);
    expect(analytics.hourlyDistribution).toHaveLength(24);
    expect(analytics.summary.totalRequests).toBe(0);
    expect(analytics.topQuestions).toEqual([]);
  });

  it('records usage and aggregates analytics when schema is ready', async () => {
    const query = vi.fn().mockImplementation((sql: string) => {
      if (sql.includes('to_regclass')) {
        return Promise.resolve([{ tbl: 'public.ai_usage_logs' }]);
      }
      if (sql.includes('INSERT INTO public.ai_usage_logs')) {
        return Promise.resolve([]);
      }
      if (sql.includes('COUNT(*)::int AS total_requests')) {
        return Promise.resolve([
          {
            total_requests: 10,
            success_requests: 8,
            out_of_scope_requests: 1,
            error_requests: 1,
            total_input_tokens: 5000,
            total_output_tokens: 2000,
            total_tokens: 7000,
            avg_duration_ms: 1450,
            failover_count: 1,
            unique_users: 3,
            guest_requests: 4,
            user_requests: 6,
          },
        ]);
      }
      if (sql.includes('TO_CHAR(')) {
        return Promise.resolve([]);
      }
      if (sql.includes('EXTRACT(HOUR')) {
        return Promise.resolve([{ hour: 14, requests: 6, total_tokens: 4200 }]);
      }
      if (sql.includes('GROUP BY normalized_question')) {
        return Promise.resolve([
          {
            normalized_question: 'quán ăn gần đây',
            sample_question: 'Quán ăn gần đây?',
            count: 4,
            avg_tokens: 650,
            success_count: 4,
            last_asked_at: new Date('2026-12-02T07:00:00.000Z'),
          },
        ]);
      }
      if (sql.includes('COALESCE(provider_used')) {
        return Promise.resolve([
          {
            provider: 'gemini',
            model_name: 'gemini-2.5-flash',
            requests: 9,
            total_tokens: 6500,
            avg_duration_ms: 1400,
          },
        ]);
      }
      if (sql.includes('GROUP BY 1') && sql.includes('status,')) {
        return Promise.resolve([
          { status: 'success', count: 8 },
          { status: 'out_of_scope', count: 1 },
          { status: 'rate_limited', count: 1 },
        ]);
      }
      return Promise.resolve([
        {
          id: 'log-1',
          created_at: new Date('2026-12-02T07:00:00.000Z'),
          actor_type: 'user',
          question_text: 'Quán ăn gần đây?',
          status: 'success',
          provider_used: 'gemini',
          model_name: 'gemini-2.5-flash',
          input_tokens: 500,
          output_tokens: 200,
          total_tokens: 700,
          token_estimated: false,
          duration_ms: 1200,
          steps_used: 2,
          failover_occurred: false,
          error_code: null,
        },
      ]);
    });

    const ds = { isInitialized: true, query } as unknown as DataSource;
    const service = new AiUsageService(ds);

    await service.recordUsage({
      actorType: 'user',
      userId: 'u-1',
      channel: 'stream',
      question: 'Quán ăn gần đây?',
      status: 'success',
      providerUsed: 'gemini',
      modelName: 'gemini-2.5-flash',
      inputTokens: 500,
      outputTokens: 200,
      totalTokens: 700,
      durationMs: 1200,
    });

    const analytics = await service.getAnalytics(14);
    expect(analytics.schemaReady).toBe(true);
    expect(analytics.summary.totalRequests).toBe(10);
    expect(analytics.summary.successRate).toBe(80);
    expect(analytics.summary.avgTokensPerRequest).toBe(700);
    expect(analytics.hourlyDistribution[14]).toEqual({
      hour: 14,
      requests: 6,
      totalTokens: 4200,
    });
    expect(analytics.topQuestions[0]).toMatchObject({
      question: 'Quán ăn gần đây?',
      count: 4,
      successRate: 100,
    });
    expect(analytics.byProvider[0]?.provider).toBe('gemini');
    expect(analytics.recentLogs[0]?.id).toBe('log-1');
  });
});
