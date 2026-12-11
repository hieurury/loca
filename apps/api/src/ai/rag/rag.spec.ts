import { AIMessageChunk } from '@langchain/core/messages';
import {
  type ExecutionContext,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../auth/enums/auth.enums.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { RedisGeoService } from '../../tracking/redis-geo.service.js';
import { AiAdminController } from '../ai-admin.controller.js';
import { AiAgentService } from '../ai-agent.service.js';
import { type AiConfig, loadAiConfig } from '../ai.config.js';
import { AI_CONFIG_TOKEN } from '../ai.dto.js';
import { AiRateLimitGuard } from '../guards/ai-rate-limit.guard.js';
import {
  LlmRouterService,
  type ChatModelLike,
  type RoutedProviderEntry,
} from '../providers/index.js';
import { GeocodeCacheService } from '../tools/index.js';
import {
  buildServiceRagDocument,
  buildTourismRagDocument,
  computeContentHash,
  cosineSimilarity,
  EmbeddingService,
  emitRagSyncEvent,
  formatPgVectorLiteral,
  HybridRetrieverService,
  normalizeVector,
  RagIndexerService,
} from './index.js';

function makeUnitVec(seed0 = 0.6, seed1 = 0.8, dim = 128): number[] {
  const v = Array.from({ length: dim }, () => 0);
  v[0] = seed0;
  v[1] = seed1;
  return normalizeVector(v);
}

const VEC_128_A = makeUnitVec(0.6, 0.8, 128);
const VEC_128_B = makeUnitVec(0.95, 0.31, 128);

function makeRagConfig(overrides: Partial<NodeJS.ProcessEnv> = {}): AiConfig {
  return loadAiConfig({
    AI_ENABLED: 'true',
    AI_PROVIDER_ORDER: 'gemini,fallback',
    AI_TIMEOUT_MS: '5000',
    AI_CIRCUIT_COOLDOWN_MS: '60000',
    AI_EMBEDDING_DIMENSIONS: '128',
    AI_GEMINI_API_KEY: 'gm-rag-secret-1111',
    AI_GEMINI_MODEL: 'gemini-3.1-flash-lite',
    AI_GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
    AI_FALLBACK_TYPE: 'openai_compatible',
    AI_FALLBACK_BASE_URL: 'https://api.openai.com/v1',
    AI_FALLBACK_API_KEY: 'fb-rag-secret-2222',
    AI_FALLBACK_MODEL: 'gpt-4o-mini',
    AI_FALLBACK_EMBEDDING_MODEL: 'text-embedding-3-small',
    AI_FALLBACK_EXTRA_HEADERS_JSON: '{"x-rag":"hdr-rag-secret-3333"}',
    ...overrides,
  });
}

describe('Phase 4 Hybrid RAG & Permission-Aware Sync', () => {
  it('builds deterministic RAG documents, normalizes vectors, and strips hidden reviews', () => {
    const unit = normalizeVector([3, 4, 0, 0]);
    expect(unit[0]).toBeCloseTo(0.6, 5);
    expect(unit[1]).toBeCloseTo(0.8, 5);
    expect(formatPgVectorLiteral(unit)).toBe('[0.6,0.8,0,0]');
    expect(cosineSimilarity(unit, [0.6, 0.8, 0, 0])).toBeCloseTo(1, 5);
    expect(() => normalizeVector([])).toThrow();
    expect(() => formatPgVectorLiteral([Number.NaN, 1])).toThrow();

    const tourismDoc = buildTourismRagDocument({
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Hồ Tà Pạ',
      address: 'Núi Tô, Tri Tôn, An Giang',
      administrative_area: { district: 'Tri Tôn', province: 'An Giang' },
      summary: 'Hồ nước xanh trên núi',
      categories: [{ code: 'khu-sinh-thai', name: 'Khu sinh thái' }],
      lat: 10.4095,
      lng: 104.9964,
    });
    expect(tourismDoc.categoryKey).toBe('khu-sinh-thai');
    expect(tourismDoc.contentText).toContain('Hồ Tà Pạ');
    expect(tourismDoc.contentHash).toBe(computeContentHash(tourismDoc.contentText));
    expect(tourismDoc.location).toEqual({ lat: 10.4095, lng: 104.9964 });

    const serviceDoc = buildServiceRagDocument(
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Quán Bò Nướng Tri Tôn',
        categorySlug: 'an-uong',
        categoryName: 'Ăn uống',
        serviceTypeName: 'Quán ăn',
        address: 'Tri Tôn, An Giang',
        connectionDetails: {
          highlights: 'Bò tơ nướng lá chúc',
          priceFrom: 80000,
          priceTo: 200000,
          menu: [{ name: 'Bò nướng tảng', price: 150000 }],
        },
        lat: 10.4218,
        lng: 105.0021,
      },
      [
        { rating: 5, comment: 'Rất ngon và phục vụ chu đáo', hidden: false },
        { rating: 1, comment: 'SECRET_HIDDEN_ABUSE_COMMENT', hidden: true },
      ],
    );

    expect(serviceDoc.contentText).toContain('Rất ngon và phục vụ chu đáo');
    expect(serviceDoc.contentText).not.toContain('SECRET_HIDDEN_ABUSE_COMMENT');
  });

  it('selects one consistent embedding profile and opens circuit breaker on failure without leaking secrets', async () => {
    let nowMs = 1_000_000;
    let shouldFail = false;

    const embService = new EmbeddingService({
      config: makeRagConfig(),
      now: () => nowMs,
      clientFactory: () => ({
        async embedQuery() {
          if (shouldFail) {
            throw Object.assign(
              new Error('429 quota exceeded key gm-rag-secret-1111'),
              { status: 429 },
            );
          }
          return [...VEC_128_A];
        },
        async embedDocuments(docs) {
          return docs.map(() => [...VEC_128_A]);
        },
      }),
    });

    expect(embService.getActiveProfile()).toEqual({
      providerId: 'gemini',
      providerType: 'gemini',
      modelName: 'gemini-embedding-001',
      dimensions: 128,
    });

    const vec = await embService.embedQuery('quán ăn ngon');
    expect(vec).toHaveLength(128);
    expect(vec[0]).toBeCloseTo(0.6, 5);
    expect(vec[1]).toBeCloseTo(0.8, 5);

    shouldFail = true;
    await expect(embService.embedQuery('bị 429')).rejects.toThrow();
    expect(embService.getStatus().circuit?.state).toBe('OPEN');

    // Immediate next attempt blocked cleanly by OPEN circuit
    await expect(embService.embedQuery('trong cooldown')).rejects.toThrow(/OPEN/);

    // Recovers smoothly after cooldown expires
    nowMs += 61_000;
    shouldFail = false;
    const recovered = await embService.embedQuery('khôi phục');
    expect(recovered[0]).toBeCloseTo(0.6, 5);
    expect(embService.getStatus().circuit?.state).toBe('CLOSED');

    // Fallback-only configuration selects fallback profile cleanly when Gemini lacks key
    const fbOnly = new EmbeddingService({
      config: makeRagConfig({ AI_GEMINI_API_KEY: '' }),
    });
    expect(fbOnly.getActiveProfile()).toEqual({
      providerId: 'fallback',
      providerType: 'openai_compatible',
      modelName: 'text-embedding-3-small',
      dimensions: 128,
    });
  });

  it('handles schema check, batch reindex, stale eviction, concurrency conflict, and sync events', async () => {
    const config = makeRagConfig();
    const tourismId = '22222222-2222-4222-8222-222222222222';
    const staleTourismId = '33333333-3333-4333-8333-333333333333';
    const serviceId = '11111111-1111-4111-8111-111111111111';

    const upsertedDocs: Array<{ sourceType: string; sourceId: string }> = [];
    const deletedDocs: Array<{ sourceType: string; ids: unknown }> = [];
    let schemaReady = false;
    let serviceCurrentlyPublic = true;

    const mockDataSource = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes("extname = 'vector'")) {
          return [{ hasPgVector: schemaReady, hasDocumentsTable: schemaReady }];
        }
        if (sql.includes('FROM tourism_places p')) {
          return [
            {
              id: tourismId,
              name: 'Hồ Tà Pạ',
              address: 'Tri Tôn',
              categories: [{ code: 'khu-sinh-thai', name: 'Khu sinh thái' }],
              lat: 10.4095,
              lng: 104.9964,
            },
          ];
        }
        if (sql.includes('FROM services s')) {
          if (!serviceCurrentlyPublic) return [];
          return [
            {
              id: serviceId,
              name: 'Quán Bò Nướng Tri Tôn',
              categorySlug: 'an-uong',
              categoryName: 'Ăn uống',
              serviceTypeName: 'Quán ăn',
              address: 'Tri Tôn',
              connectionDetails: {},
              lat: 10.4218,
              lng: 105.0021,
            },
          ];
        }
        if (sql.includes("to_regclass('feedback.reviews')")) {
          return [{ ready: true }];
        }
        if (sql.includes('FROM feedback.reviews')) {
          expect(sql).toContain('NOT r.hidden');
          return [
            {
              serviceId,
              rating: 5,
              comment: 'Đặc sản ngon',
              hidden: false,
            },
          ];
        }
        if (sql.includes('SELECT DISTINCT source_id AS "sourceId" FROM ai_search_documents')) {
          return params[0] === 'tourism'
            ? [{ sourceId: tourismId }, { sourceId: staleTourismId }]
            : [];
        }
        if (sql.includes('SELECT source_id AS "sourceId", content_hash')) {
          // Suppose tourism doc already matches unchanged if needed, service is new
          return [];
        }
        if (sql.includes('DELETE FROM ai_search_documents')) {
          deletedDocs.push({ sourceType: String(params[0]), ids: params[1] });
          return [];
        }
        if (sql.includes('INSERT INTO ai_search_documents')) {
          upsertedDocs.push({
            sourceType: String(params[0]),
            sourceId: String(params[1]),
          });
          return [];
        }
        if (sql.includes('GROUP BY source_type')) {
          return [
            { sourceType: 'tourism', count: 1 },
            { sourceType: 'service', count: 1 },
          ];
        }
        return [];
      }),
    } as unknown as DataSource;

    let releaseDelayedBatch: (() => void) | null = null;
    let holdFirstBatch = false;

    const embService = new EmbeddingService({
      config,
      clientFactory: () => ({
        async embedQuery() {
          return [...VEC_128_B];
        },
        async embedDocuments(docs) {
          if (holdFirstBatch) {
            holdFirstBatch = false;
            await new Promise<void>((resolve) => {
              releaseDelayedBatch = resolve;
            });
          }
          return docs.map(() => [...VEC_128_A]);
        },
      }),
    });

    const indexer = new RagIndexerService(mockDataSource, embService, config);

    // Schema not ready -> 503
    await expect(indexer.reindexAll()).rejects.toMatchObject({ status: 503 });

    // Enable schema and test full reindex + stale eviction + concurrent 409 lock
    schemaReady = true;
    holdFirstBatch = true;
    const firstRun = indexer.reindexAll({ sourceType: 'all' });
    await new Promise((r) => setTimeout(r, 15));
    await expect(indexer.reindexAll({ sourceType: 'all' })).rejects.toMatchObject({
      status: 409,
    });
    releaseDelayedBatch?.();
    const summary = await firstRun;
    expect(summary.scanned).toBe(2);
    expect(summary.indexed).toBe(2);
    expect(summary.removed).toBe(1);
    expect(deletedDocs).toContainEqual({
      sourceType: 'tourism',
      ids: [staleTourismId],
    });
    expect(upsertedDocs).toHaveLength(2);

    // Event-driven sync removes suspended/hidden service immediately
    indexer.onModuleInit();
    serviceCurrentlyPublic = false;
    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'upsert',
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(deletedDocs).toContainEqual({
      sourceType: 'service',
      ids: serviceId,
    });
    indexer.onModuleDestroy();

    // Upstream embedding failure (e.g. 404 invalid model name) returns 503 with redacted hint instead of raw 500
    const badModelConfig = makeRagConfig({
      AI_GEMINI_API_KEY: 'AIzaSyFakeRagSecretKey123456',
      AI_GEMINI_EMBEDDING_MODEL: 'text-embedding-001',
    });
    const failingEmbService = new EmbeddingService({
      config: badModelConfig,
      clientFactory: () => ({
        async embedQuery() {
          throw new Error('not used');
        },
        async embedDocuments() {
          throw new Error(
            '[404 Not Found] models/text-embedding-001 is not found for API version v1beta (key=AIzaSyFakeRagSecretKey123456)',
          );
        },
      }),
    });
    const failingIndexer = new RagIndexerService(
      mockDataSource,
      failingEmbService,
      badModelConfig,
    );
    await expect(failingIndexer.reindexAll({ sourceType: 'tourism' })).rejects.toMatchObject({
      status: 503,
      response: {
        code: 'RAG_REINDEX_FAILED',
      },
    });
    try {
      await failingIndexer.reindexAll({ sourceType: 'tourism' });
    } catch (err: any) {
      const msg = String(err?.getResponse?.()?.message ?? err?.message ?? '');
      expect(msg).toContain('gemini/text-embedding-001');
      expect(msg).toContain('gemini-embedding-001');
      expect(msg).not.toContain('AIzaSyFakeRagSecretKey123456');
    }
  });

  it('ranks semantic Vietnamese synonym matches via HybridRetriever with live SQL checks and falls back cleanly on embedding failure', async () => {
    const config = makeRagConfig();
    const serviceId = '11111111-1111-4111-8111-111111111111';
    const tourismId = '22222222-2222-4222-8222-222222222222';
    let failEmbed = false;

    const embService = new EmbeddingService({
      config,
      clientFactory: () => ({
        async embedQuery() {
          if (failEmbed) {
            throw Object.assign(new Error('Embedding timeout'), {
              status: 504,
            });
          }
          return [...VEC_128_B];
        },
        async embedDocuments(docs) {
          return docs.map(() => [...VEC_128_B]);
        },
      }),
    });

    const mockIndexer = {
      checkSchemaReady: vi.fn().mockResolvedValue({
        schemaReady: true,
        hasPgVector: true,
        hasDocumentsTable: true,
      }),
    } as unknown as RagIndexerService;

    const seenSqlQueries: string[] = [];
    const mockDataSource = {
      query: vi.fn(async (sql: string) => {
        seenSqlQueries.push(sql);
        if (sql.includes('FROM ai_search_documents d') && sql.includes('JOIN services s')) {
          return [
            {
              id: serviceId,
              name: 'Quán Bò Nướng Tri Tôn',
              description: 'Đặc sản buổi tối quanh Tri Tôn',
              address: 'Tri Tôn, An Giang',
              locationType: 'fixed',
              latitude: 10.4218,
              longitude: 105.0021,
              currentlyOnline: false,
              operatingStatus: 'OFFLINE',
              categorySlug: 'an-uong',
              categoryName: 'Ăn uống',
              vectorScore: 0.91,
            },
          ];
        }
        if (sql.includes('FROM ai_search_documents d') && sql.includes('JOIN tourism_places p')) {
          return [
            {
              id: tourismId,
              profile: {
                name: 'Hồ Tà Pạ',
                summary: 'Cảnh đẹp buổi chiều',
                address: 'Tri Tôn',
                location: { type: 'Point', coordinates: [104.9964, 10.4095] },
              },
              categories: [{ id: 'cat-1', code: 'khu-sinh-thai', name: 'Khu sinh thái' }],
              media: [],
              distanceKm: 1.2,
              vectorScore: 0.88,
            },
          ];
        }
        return [];
      }),
    } as unknown as DataSource;

    const mockTourismService = {
      publicCategories: vi.fn().mockResolvedValue([
        { code: 'khu-sinh-thai', name: 'Khu sinh thái', is_active: true },
      ]),
      // Lexical intentionally misses synonym phrasing to prove vector retrieval supplies it!
      searchPublicForAi: vi.fn().mockResolvedValue({
        features: [],
        total: 0,
        retrievalMode: 'postgis_lexical',
      }),
      publicPlace: vi.fn(),
    };

    const mockServicesService = {
      getCategories: vi.fn().mockResolvedValue([
        {
          slug: 'an-uong',
          name: 'Ăn uống',
          isActive: true,
          types: [{ slug: 'quan-an', name: 'Quán ăn', isActive: true }],
        },
      ]),
      // Lexical returns empty on synonym phrasing ("chỗ ăn buổi tối"), vector supplies real match
      searchCatalogForPlanning: vi.fn().mockResolvedValue({
        items: [],
        count: 0,
        mode: 'planning',
        retrievalMode: 'postgis_lexical',
      }),
      getServiceById: vi.fn(),
    };

    const retriever = new HybridRetrieverService(
      mockDataSource,
      embService,
      mockIndexer,
      mockTourismService as any,
      mockServicesService as any,
      { visibleIds: vi.fn().mockResolvedValue([]) } as any,
      undefined,
      config,
    );

    const svcRes = await retriever.searchServices({
      keyword: 'chỗ ăn buổi tối',
      mode: 'planning',
    });
    expect(svcRes.retrievalMode).toBe('hybrid_vector');
    expect(svcRes.items).toHaveLength(1);
    expect(svcRes.items[0]?.id).toBe(serviceId);

    // Ensure SQL enforces mandatory live source re-check (prevent hidden/suspended leakage)
    const serviceVectorSql = seenSqlQueries.find((q) =>
      q.includes('JOIN services s'),
    );
    expect(serviceVectorSql).toContain("s.approval_status = 'APPROVED'");
    expect(serviceVectorSql).toContain('s.deleted_at IS NULL');
    expect(serviceVectorSql).toContain("u.status = 'ACTIVE'");

    const tourismRes = await retriever.searchTourism({
      keyword: 'nơi ngắm cảnh thiên nhiên chiều mát',
    });
    expect(tourismRes.retrievalMode).toBe('hybrid_vector');
    expect(tourismRes.features[0]?.id).toBe(tourismId);
    const tourismVectorSql = seenSqlQueries.find((q) =>
      q.includes('JOIN tourism_places p'),
    );
    expect(tourismVectorSql).toContain("p.publication_status = 'PUBLISHED'");

    // Now simulate Embedding 504 outage during a full LangGraph chat run -> automatic degradation!
    failEmbed = true;
    const model: ChatModelLike = {
      async invoke() {
        throw new Error('unused');
      },
      bindTools() {
        return model;
      },
      stream: (() => {
        let step = 0;
        return async () => {
          const current = step;
          step += 1;
          async function* gen() {
            if (current === 0) {
              yield new AIMessageChunk({
                content: '',
                tool_calls: [
                  {
                    id: 'tc1',
                    name: 'search_services_catalog',
                    args: { keyword: 'ăn tối', mode: 'planning' },
                  },
                ],
              });
              return;
            }
            yield new AIMessageChunk({
              content: 'Đã hạ cấp tìm kiếm an toàn khi dịch vụ embedding gián đoạn.',
            });
          }
          return gen();
        };
      })(),
    };

    const router = new LlmRouterService({
      config,
      providers: new Map<AiConfig['providerOrder'][number], RoutedProviderEntry>([
        [
          'gemini',
          {
            id: 'gemini',
            providerType: 'gemini',
            modelName: config.gemini.model,
            createModel: () => model,
          },
        ],
      ]),
    });

    const agentService = new AiAgentService(
      router,
      { lookup: vi.fn() } as unknown as GeocodeCacheService,
      { getDirections: vi.fn() } as any,
      mockTourismService as any,
      mockServicesService as any,
      { publicReviews: vi.fn() } as any,
      undefined,
      undefined,
      undefined,
      config,
      retriever,
    );

    const chatOut = await agentService.chat({
      message: 'Tìm chỗ ăn tối quanh đây',
    });
    expect(chatOut.meta.retrievalMode).toBe('postgis_lexical_fallback');
    expect(chatOut.answer).toContain('hạ cấp');
  });

  it('protects POST /admin/ai/reindex and GET /admin/ai/status with Admin RBAC and hides all secrets', async () => {
    const config = makeRagConfig();
    let activeUser: { id: string; role: UserRole; status: string } | undefined;

    const mockRagIndexer = {
      getStatusSnapshot: vi.fn().mockResolvedValue({
        schemaReady: true,
        hasPgVector: true,
        hasDocumentsTable: true,
        reindexing: false,
        indexedCounts: { tourism: 4, service: 9, total: 13 },
        lastReindex: null,
        embedding: {
          configured: true,
          providerId: 'gemini',
          providerType: 'gemini',
          modelName: 'gemini-embedding-001',
          dimensions: 768,
          circuit: {
            providerId: 'gemini',
            state: 'CLOSED',
            consecutiveFailures: 0,
            openedAt: null,
            cooldownUntil: null,
            lastErrorCode: null,
          },
        },
      }),
      reindexAll: vi.fn().mockResolvedValue({
        sourceType: 'all',
        providerUsed: 'gemini',
        modelName: 'gemini-embedding-001',
        dimensions: 768,
        scanned: 13,
        indexed: 13,
        skippedUnchanged: 0,
        removed: 0,
        durationMs: 320,
        completedAt: new Date().toISOString(),
      }),
    } as unknown as RagIndexerService;

    const router = new LlmRouterService({ config });
    const aiService = new AiAgentService(
      router,
      { lookup: vi.fn() } as unknown as GeocodeCacheService,
      { getDirections: vi.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      undefined,
      undefined,
      undefined,
      config,
      undefined,
      mockRagIndexer,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [AiAdminController],
      providers: [
        Reflector,
        RolesGuard,
        { provide: AI_CONFIG_TOKEN, useValue: config },
        { provide: RedisGeoService, useValue: { getPresenceClient: () => null } },
        AiRateLimitGuard,
        { provide: AiAgentService, useValue: aiService },
      ],
    })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          if (!activeUser) return false;
          ctx.switchToHttp().getRequest().user = activeUser;
          return true;
        },
      })
      .compile();

    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    try {
      const server = app.getHttpServer();

      activeUser = { id: 'u1', role: UserRole.USER, status: 'ACTIVE' };
      await request(server)
        .post('/admin/ai/reindex')
        .send({ sourceType: 'all' })
        .expect(403);

      activeUser = { id: 'a1', role: UserRole.ADMIN, status: 'ACTIVE' };
      const statusRes = await request(server).get('/admin/ai/status').expect(200);
      expect(statusRes.body.ragMode).toBe('hybrid_vector');
      expect(statusRes.body.rag.indexedCounts.total).toBe(13);

      const reindexRes = await request(server)
        .post('/admin/ai/reindex')
        .send({ sourceType: 'all', force: true })
        .expect(200);
      expect(reindexRes.body.indexed).toBe(13);

      const dump = JSON.stringify({
        status: statusRes.body,
        reindex: reindexRes.body,
      });
      expect(dump).not.toContain('gm-rag-secret');
      expect(dump).not.toContain('fb-rag-secret');
      expect(dump).not.toContain('hdr-rag-secret');
    } finally {
      await app.close();
    }
  });
});
