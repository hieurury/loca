import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  type AiConfig,
  type AiProviderId,
  loadAiConfig,
  redactAiSecrets,
} from '../ai.config.js';
import { AI_CONFIG_TOKEN } from '../ai.dto.js';
import {
  EmbeddingService,
  type EmbeddingStatusSnapshot,
} from './embedding.service.js';
import {
  buildServiceRagDocument,
  buildTourismRagDocument,
  type BuiltRagDocument,
  formatPgVectorLiteral,
  type PublicReviewExcerpt,
} from './rag-document.builder.js';
import {
  onRagSyncEvent,
  type RagSourceType,
  type RagSyncAction,
  type RagSyncEventPayload,
} from './rag-sync.events.js';

export interface RagSchemaStatus {
  schemaReady: boolean;
  hasPgVector: boolean;
  hasDocumentsTable: boolean;
}

export interface RagIndexedCounts {
  tourism: number;
  service: number;
  total: number;
}

export interface RagReindexSummary {
  sourceType: 'all' | RagSourceType;
  providerUsed: AiProviderId;
  modelName: string;
  dimensions: number;
  scanned: number;
  indexed: number;
  skippedUnchanged: number;
  removed: number;
  durationMs: number;
  completedAt: string;
}

export interface RagStatusSnapshot {
  schemaReady: boolean;
  hasPgVector: boolean;
  hasDocumentsTable: boolean;
  reindexing: boolean;
  indexedCounts: RagIndexedCounts;
  lastReindex: RagReindexSummary | null;
  embedding: EmbeddingStatusSnapshot;
}

const EMBED_BATCH_SIZE = 20;
const SCHEMA_CACHE_TTL_MS = 60_000;

@Injectable()
export class RagIndexerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RagIndexerService.name);
  private readonly config: AiConfig;
  private unsubscribeSync: (() => void) | null = null;
  private reindexing = false;
  private lastReindex: RagReindexSummary | null = null;
  private schemaCache: { checkedAt: number; status: RagSchemaStatus } | null =
    null;

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(EmbeddingService)
    private readonly embeddingService: EmbeddingService,
    @Optional()
    @Inject(AI_CONFIG_TOKEN)
    configOverride?: AiConfig,
  ) {
    this.config = configOverride ?? loadAiConfig();
  }

  onModuleInit(): void {
    if (!this.unsubscribeSync) {
      this.unsubscribeSync = onRagSyncEvent((payload) =>
        this.handleSyncEvent(payload),
      );
    }
  }

  onModuleDestroy(): void {
    if (this.unsubscribeSync) {
      this.unsubscribeSync();
      this.unsubscribeSync = null;
    }
  }

  async checkSchemaReady(force = false): Promise<RagSchemaStatus> {
    const now = Date.now();
    if (
      !force &&
      this.schemaCache &&
      now - this.schemaCache.checkedAt < SCHEMA_CACHE_TTL_MS
    ) {
      return this.schemaCache.status;
    }

    try {
      const rows = (await this.dataSource.query(`
        SELECT
          EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector') AS "hasPgVector",
          (to_regclass('public.ai_search_documents') IS NOT NULL) AS "hasDocumentsTable"
      `)) as Array<{ hasPgVector?: boolean; hasDocumentsTable?: boolean }>;
      const row = rows[0] ?? {};
      const hasPgVector = row.hasPgVector === true;
      const hasDocumentsTable = row.hasDocumentsTable === true;
      const status: RagSchemaStatus = {
        schemaReady: hasPgVector && hasDocumentsTable,
        hasPgVector,
        hasDocumentsTable,
      };
      this.schemaCache = { checkedAt: now, status };
      return status;
    } catch {
      const fallbackStatus: RagSchemaStatus = {
        schemaReady: false,
        hasPgVector: false,
        hasDocumentsTable: false,
      };
      return fallbackStatus;
    }
  }

  async handleSyncEvent(payload: RagSyncEventPayload): Promise<void> {
    try {
      await this.syncSingleEntity(
        payload.sourceType,
        payload.sourceId,
        payload.action,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown RAG sync error';
      this.logger.warn(
        `RAG async sync failed for ${payload.sourceType}:${payload.sourceId}: ${redactAiSecrets(msg, this.config).slice(0, 180)}`,
      );
    }
  }

  async syncSingleEntity(
    sourceType: RagSourceType,
    sourceId: string,
    action: RagSyncAction = 'upsert',
  ): Promise<{
    synced: boolean;
    action?: 'upserted' | 'deleted' | 'unchanged';
    reason?: string;
  }> {
    const schema = await this.checkSchemaReady();
    if (!schema.schemaReady) {
      return { synced: false, reason: 'schema_not_ready' };
    }

    if (action === 'delete') {
      await this.dataSource.query(
        'DELETE FROM ai_search_documents WHERE source_type = $1 AND source_id = $2',
        [sourceType, sourceId],
      );
      return { synced: true, action: 'deleted' };
    }

    const docs =
      sourceType === 'tourism'
        ? await this.loadPublicTourismDocuments(sourceId)
        : await this.loadPublicServiceDocuments(sourceId);

    if (docs.length === 0) {
      await this.dataSource.query(
        'DELETE FROM ai_search_documents WHERE source_type = $1 AND source_id = $2',
        [sourceType, sourceId],
      );
      return { synced: true, action: 'deleted' };
    }

    const doc = docs[0]!;
    const profile = this.embeddingService.getActiveProfile();
    if (!profile) {
      return { synced: false, reason: 'embedding_not_configured' };
    }

    const existing = (await this.dataSource.query(
      `SELECT content_hash AS "contentHash", dimensions
       FROM ai_search_documents
       WHERE source_type = $1 AND source_id = $2
         AND embedding_provider = $3 AND embedding_model = $4
       LIMIT 1`,
      [sourceType, sourceId, profile.providerId, profile.modelName],
    )) as Array<{ contentHash?: string; dimensions?: number }>;

    if (
      existing[0]?.contentHash === doc.contentHash &&
      existing[0]?.dimensions === profile.dimensions
    ) {
      return { synced: true, action: 'unchanged' };
    }

    const [vector] = await this.embeddingService.embedDocuments([
      doc.contentText,
    ]);
    if (!vector) {
      return { synced: false, reason: 'empty_vector' };
    }

    await this.upsertIndexedDocument(doc, vector, profile);
    return { synced: true, action: 'upserted' };
  }

  async reindexAll(options: {
    sourceType?: 'all' | RagSourceType;
    force?: boolean;
  } = {}): Promise<RagReindexSummary> {
    if (this.reindexing) {
      throw new ConflictException({
        code: 'REINDEX_IN_PROGRESS',
        message: 'Tiến trình đồng bộ chỉ mục RAG đang chạy. Vui lòng chờ hoàn tất.',
      });
    }

    const schema = await this.checkSchemaReady(true);
    if (!schema.schemaReady) {
      throw new ServiceUnavailableException({
        code: 'RAG_SCHEMA_NOT_READY',
        message:
          'Bảng ai_search_documents hoặc extension pgvector chưa được cài đặt trong PostgreSQL.',
      });
    }

    const profile = this.embeddingService.getActiveProfile();
    if (!profile) {
      throw new ServiceUnavailableException({
        code: 'EMBEDDING_NOT_CONFIGURED',
        message:
          'Chưa cấu hình khóa hoặc mô hình embedding hợp lệ để tạo chỉ mục vector.',
      });
    }

    const sourceType = options.sourceType ?? 'all';
    const force = Boolean(options.force);
    const startedAt = Date.now();
    this.reindexing = true;

    let scanned = 0;
    let indexed = 0;
    let skippedUnchanged = 0;
    let removed = 0;

    try {
      const targets: RagSourceType[] =
        sourceType === 'all' ? ['tourism', 'service'] : [sourceType];

      for (const target of targets) {
        const docs =
          target === 'tourism'
            ? await this.loadPublicTourismDocuments()
            : await this.loadPublicServiceDocuments();
        scanned += docs.length;

        const allExistingIdsRows = (await this.dataSource.query(
          'SELECT DISTINCT source_id AS "sourceId" FROM ai_search_documents WHERE source_type = $1',
          [target],
        )) as Array<{ sourceId: string }>;

        const activeIds = new Set(docs.map((d) => d.sourceId));
        const staleIds = allExistingIdsRows
          .map((r) => r.sourceId)
          .filter((id) => !activeIds.has(id));

        if (staleIds.length > 0) {
          await this.dataSource.query(
            'DELETE FROM ai_search_documents WHERE source_type = $1 AND source_id = ANY($2::uuid[])',
            [target, staleIds],
          );
          removed += staleIds.length;
        }

        const currentModelRows = (await this.dataSource.query(
          `SELECT source_id AS "sourceId", content_hash AS "contentHash", dimensions
           FROM ai_search_documents
           WHERE source_type = $1
             AND embedding_provider = $2
             AND embedding_model = $3`,
          [target, profile.providerId, profile.modelName],
        )) as Array<{
          sourceId: string;
          contentHash: string;
          dimensions: number;
        }>;

        const existingMap = new Map(
          currentModelRows.map((r) => [r.sourceId, r]),
        );

        const toEmbed: BuiltRagDocument[] = [];
        for (const doc of docs) {
          const prev = existingMap.get(doc.sourceId);
          if (
            !force &&
            prev &&
            prev.contentHash === doc.contentHash &&
            prev.dimensions === profile.dimensions
          ) {
            skippedUnchanged += 1;
            continue;
          }
          toEmbed.push(doc);
        }

        for (let i = 0; i < toEmbed.length; i += EMBED_BATCH_SIZE) {
          const batch = toEmbed.slice(i, i + EMBED_BATCH_SIZE);
          const vectors = await this.embeddingService.embedDocuments(
            batch.map((b) => b.contentText),
          );
          for (let j = 0; j < batch.length; j += 1) {
            const doc = batch[j]!;
            const vec = vectors[j];
            if (!vec) continue;
            await this.upsertIndexedDocument(doc, vec, profile);
            indexed += 1;
          }
        }
      }

      const summary: RagReindexSummary = {
        sourceType,
        providerUsed: profile.providerId,
        modelName: profile.modelName,
        dimensions: profile.dimensions,
        scanned,
        indexed,
        skippedUnchanged,
        removed,
        durationMs: Math.max(0, Date.now() - startedAt),
        completedAt: new Date().toISOString(),
      };
      this.lastReindex = summary;
      return summary;
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      const rawMsg =
        err instanceof Error ? err.message : 'Lỗi không xác định khi tạo embedding.';
      const safeMsg = redactAiSecrets(rawMsg, this.config)
        .slice(0, 240)
        .replace(/\.+$/, '');
      this.logger.warn(
        `RAG reindex failed (${profile.providerId}/${profile.modelName}): ${safeMsg}`,
      );
      const isInvalidModelOrEmpty =
        /\b404\b|not found|is not found for API version|nhận 0,\s*kỳ vọng/i.test(
          rawMsg,
        );
      const hint = isInvalidModelOrEmpty
        ? ` Kiểm tra lại tên mô hình embedding '${profile.modelName}' trên ${profile.providerId} (với Gemini dùng AI_GEMINI_EMBEDDING_MODEL=gemini-embedding-001).`
        : '';
      throw new ServiceUnavailableException({
        code: 'RAG_REINDEX_FAILED',
        message: `Không thể đồng bộ chỉ mục RAG bằng ${profile.providerId}/${profile.modelName}: ${safeMsg}.${hint}`,
      });
    } finally {
      this.reindexing = false;
    }
  }

  async getStatusSnapshot(): Promise<RagStatusSnapshot> {
    const schema = await this.checkSchemaReady();
    const embedding = this.embeddingService.getStatus();
    let indexedCounts: RagIndexedCounts = { tourism: 0, service: 0, total: 0 };

    if (schema.hasDocumentsTable) {
      try {
        const params: unknown[] = [];
        let filterSql = 'WHERE is_public = true';
        if (embedding.configured && embedding.providerId && embedding.modelName) {
          params.push(
            embedding.providerId,
            embedding.modelName,
            embedding.dimensions,
          );
          filterSql +=
            ' AND embedding_provider = $1 AND embedding_model = $2 AND dimensions = $3';
        }
        const rows = (await this.dataSource.query(
          `SELECT source_type AS "sourceType", COUNT(*)::int AS count
           FROM ai_search_documents
           ${filterSql}
           GROUP BY source_type`,
          params,
        )) as Array<{ sourceType: string; count: number }>;

        for (const r of rows) {
          if (r.sourceType === 'tourism') indexedCounts.tourism = Number(r.count) || 0;
          if (r.sourceType === 'service') indexedCounts.service = Number(r.count) || 0;
        }
        indexedCounts.total = indexedCounts.tourism + indexedCounts.service;
      } catch {
        indexedCounts = { tourism: 0, service: 0, total: 0 };
      }
    }

    return {
      schemaReady: schema.schemaReady,
      hasPgVector: schema.hasPgVector,
      hasDocumentsTable: schema.hasDocumentsTable,
      reindexing: this.reindexing,
      indexedCounts,
      lastReindex: this.lastReindex,
      embedding,
    };
  }

  private async upsertIndexedDocument(
    doc: BuiltRagDocument,
    vector: readonly number[],
    profile: {
      providerId: AiProviderId;
      modelName: string;
      dimensions: number;
    },
  ): Promise<void> {
    const vectorLiteral = formatPgVectorLiteral(vector);
    const lat = doc.location?.lat ?? null;
    const lng = doc.location?.lng ?? null;

    await this.dataSource.query(
      `INSERT INTO ai_search_documents (
         source_type, source_id, content_text, content_hash,
         embedding_provider, embedding_model, dimensions,
         embedding, location, category_key, is_public, updated_at
       )
       VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8::vector,
         CASE
           WHEN $9::float8 IS NOT NULL AND $10::float8 IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($10::float8, $9::float8), 4326)::geography
           ELSE NULL
         END,
         $11, true, NOW()
       )
       ON CONFLICT (source_type, source_id, embedding_provider, embedding_model)
       DO UPDATE SET
         content_text = EXCLUDED.content_text,
         content_hash = EXCLUDED.content_hash,
         dimensions = EXCLUDED.dimensions,
         embedding = EXCLUDED.embedding,
         location = EXCLUDED.location,
         category_key = EXCLUDED.category_key,
         is_public = true,
         updated_at = NOW()`,
      [
        doc.sourceType,
        doc.sourceId,
        doc.contentText,
        doc.contentHash,
        profile.providerId,
        profile.modelName,
        profile.dimensions,
        vectorLiteral,
        lat,
        lng,
        doc.categoryKey,
      ],
    );
  }

  private async loadPublicTourismDocuments(
    onlyPlaceId?: string,
  ): Promise<BuiltRagDocument[]> {
    const params: unknown[] = [];
    const where: string[] = ["p.publication_status = 'PUBLISHED'"];
    if (onlyPlaceId) {
      params.push(onlyPlaceId);
      where.push(`p.id = $${params.length}`);
    }

    const rows = (await this.dataSource.query(
      `SELECT
         p.id,
         f.name,
         f.alternative_names,
         f.address,
         f.administrative_area,
         f.summary,
         f.description,
         f.visit_notes,
         f.opening_hours,
         f.admission,
         f.operation_status,
         ST_Y(f.location)::float8 AS lat,
         ST_X(f.location)::float8 AS lng,
         COALESCE(
           (
             SELECT jsonb_agg(jsonb_build_object('code', c.code, 'name', c.name) ORDER BY c.code)
             FROM tourism_categories c
             JOIN tourism_place_categories pc ON pc.category_id = c.id
             WHERE pc.place_id = p.id AND c.is_active = true
           ),
           '[]'::jsonb
         ) AS categories
       FROM tourism_places p
       JOIN tourism_place_profiles f ON f.place_id = p.id
       WHERE ${where.join(' AND ')}
       ORDER BY p.id ASC`,
      params,
    )) as Array<Record<string, any>>;

    return rows.map((row) => buildTourismRagDocument(row as any));
  }

  private async loadPublicServiceDocuments(
    onlyServiceId?: string,
  ): Promise<BuiltRagDocument[]> {
    const params: unknown[] = [];
    const where: string[] = [
      's.deleted_at IS NULL',
      "s.approval_status = 'APPROVED'",
      '(s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until <= NOW()))',
      "u.status = 'ACTIVE'",
      'u.deleted_at IS NULL',
      'st.is_active = true',
      'sc.is_active = true',
    ];
    if (onlyServiceId) {
      params.push(onlyServiceId);
      where.push(`s.id = $${params.length}`);
    }

    const pointGeom =
      'COALESCE(pub.base_location::geometry, s.base_location::geometry, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location::geometry END)';

    const rows = (await this.dataSource.query(
      `SELECT
         s.id,
         COALESCE(pub.name, s.name) AS name,
         COALESCE(pub.description, s.description) AS description,
         COALESCE(pub.address, s.address) AS address,
         COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
         CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
         ST_Y(${pointGeom})::float8 AS lat,
         ST_X(${pointGeom})::float8 AS lng,
         st.slug AS "serviceTypeSlug",
         st.name AS "serviceTypeName",
         sc.slug AS "categorySlug",
         sc.name AS "categoryName"
       FROM services s
       JOIN users u ON u.id = s.owner_id
       LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
       JOIN service_types st ON st.id = s.service_type_id
       JOIN service_categories sc ON sc.id = st.category_id
       LEFT JOIN service_presence sp ON sp.service_id = s.id
       WHERE ${where.join(' AND ')}
       ORDER BY s.id ASC`,
      params,
    )) as Array<Record<string, any>>;

    if (rows.length === 0) return [];

    const serviceIds = rows.map((r) => String(r.id));
    const reviewMap = await this.loadPublicReviewsForServices(serviceIds);

    return rows.map((row) =>
      buildServiceRagDocument(
        row as any,
        reviewMap.get(String(row.id)) ?? [],
      ),
    );
  }

  private async loadPublicReviewsForServices(
    serviceIds: string[],
  ): Promise<Map<string, PublicReviewExcerpt[]>> {
    const grouped = new Map<string, PublicReviewExcerpt[]>();
    if (serviceIds.length === 0) return grouped;

    try {
      const [schema] = (await this.dataSource.query(
        "SELECT to_regclass('feedback.reviews') IS NOT NULL AS ready",
      )) as Array<{ ready?: boolean }>;
      if (!schema?.ready) return grouped;

      const rows = (await this.dataSource.query(
        `SELECT
           r.service_id AS "serviceId",
           r.rating,
           r.comment,
           r.hidden
         FROM feedback.reviews r
         WHERE r.service_id = ANY($1::uuid[])
           AND NOT r.hidden
         ORDER BY r.service_id, r.created_at DESC`,
        [serviceIds],
      )) as Array<{
        serviceId: string;
        rating?: number | null;
        comment?: string | null;
        hidden?: boolean;
      }>;

      for (const r of rows) {
        if (r.hidden) continue;
        const list = grouped.get(r.serviceId) ?? [];
        if (list.length >= 5) continue;
        list.push({
          rating: r.rating,
          comment: r.comment,
          hidden: false,
        });
        grouped.set(r.serviceId, list);
      }
    } catch {
      // Optional feedback schema must never block service indexing.
    }

    return grouped;
  }
}
