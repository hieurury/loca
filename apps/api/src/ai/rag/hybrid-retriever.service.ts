import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  type ServiceAiSearchParams,
  ServicesService,
} from '../../services/services.service.js';
import {
  publicFeature,
  type TourismAiSearchParams,
  TourismService,
} from '../../tourism/tourism.service.js';
import { OnlinePresenceService } from '../../tracking/online-presence.service.js';
import { SimulationState } from '../../tracking/simulation-state.js';
import { type AiConfig, loadAiConfig, redactAiSecrets } from '../ai.config.js';
import { AI_CONFIG_TOKEN } from '../ai.dto.js';
import {
  buildAreaFilterSql,
  detectLexicalExtensions,
  type LexicalExtensionFlags,
  type RetrievalMode,
} from '../tools/index.js';
import { EmbeddingService } from './embedding.service.js';
import { formatPgVectorLiteral } from './rag-document.builder.js';
import { RagIndexerService } from './rag-indexer.service.js';

const TOURISM_PROFILE_SELECT = `(to_jsonb(f)-'location'-'boundary'-'entrance_location') || jsonb_build_object('location',ST_AsGeoJSON(f.location)::jsonb,'boundary',ST_AsGeoJSON(f.boundary)::jsonb,'entrance_location',ST_AsGeoJSON(f.entrance_location)::jsonb)`;

function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      (err as { name?: unknown }).name === 'AbortError',
  );
}

function hasValidPoint(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function mergeRankedItems<T extends { id: string }>(
  vectorEntries: Array<{ item: T; vectorScore: number }>,
  lexicalItems: T[],
  limit: number,
): T[] {
  const scored = new Map<string, { item: T; score: number }>();

  for (let i = 0; i < vectorEntries.length; i += 1) {
    const entry = vectorEntries[i]!;
    const vScore = Number.isFinite(entry.vectorScore) ? entry.vectorScore : 0;
    const score = 0.65 * vScore + 0.25 / (i + 1);
    scored.set(entry.item.id, { item: entry.item, score });
  }

  for (let i = 0; i < lexicalItems.length; i += 1) {
    const item = lexicalItems[i]!;
    const lexScore = 0.45 / (i + 1);
    const prev = scored.get(item.id);
    if (prev) {
      prev.score += lexScore;
    } else {
      scored.set(item.id, { item, score: lexScore });
    }
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

@Injectable()
export class HybridRetrieverService {
  private readonly logger = new Logger(HybridRetrieverService.name);
  private readonly config: AiConfig;

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(EmbeddingService)
    private readonly embeddingService: EmbeddingService,
    @Inject(RagIndexerService)
    private readonly ragIndexer: RagIndexerService,
    @Inject(TourismService)
    private readonly tourismService: TourismService,
    @Inject(ServicesService)
    private readonly servicesService: ServicesService,
    @Optional()
    @Inject(OnlinePresenceService)
    private readonly onlinePresence?: OnlinePresenceService,
    @Optional()
    @Inject(SimulationState)
    private readonly simulation?: SimulationState,
    @Optional()
    @Inject(AI_CONFIG_TOKEN)
    configOverride?: AiConfig,
  ) {
    this.config = configOverride ?? loadAiConfig();
  }

  private lexicalExtCache?: {
    checkedAt: number;
    flags: LexicalExtensionFlags;
  };

  private async getLexicalExtensions(): Promise<LexicalExtensionFlags> {
    const now = Date.now();
    if (this.lexicalExtCache && now - this.lexicalExtCache.checkedAt < 60_000) {
      return this.lexicalExtCache.flags;
    }
    const flags = await detectLexicalExtensions((sql) =>
      this.dataSource.query(sql),
    );
    this.lexicalExtCache = { checkedAt: now, flags };
    return flags;
  }

  private serviceLocationPoint(geography: boolean): string {
    const fallback = geography
      ? 'COALESCE(pub.base_location::geography, s.base_location, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location END)'
      : 'COALESCE(pub.base_location::geometry, s.base_location::geometry, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location::geometry END)';
    return this.simulation?.pointSql(fallback, !geography) ?? fallback;
  }

  private async hasIndexedModelDocuments(
    sourceType: 'tourism' | 'service',
    providerId: string,
    modelName: string,
    dimensions: number,
  ): Promise<boolean> {
    try {
      const [row] = (await this.dataSource.query(
        `SELECT EXISTS (
           SELECT 1 FROM ai_search_documents
           WHERE source_type = $1
             AND embedding_provider = $2
             AND embedding_model = $3
             AND dimensions = $4
             AND is_public = true
             AND embedding IS NOT NULL
         ) AS "hasDocs"`,
        [sourceType, providerId, modelName, dimensions],
      )) as Array<{ hasDocs?: boolean }>;
      return row?.hasDocs === true;
    } catch {
      return false;
    }
  }

  async searchTourism(
    params: TourismAiSearchParams = {},
    signal?: AbortSignal,
  ): Promise<{
    features: any[];
    total: number;
    retrievalMode: RetrievalMode;
  }> {
    const keyword = params.keyword?.trim() ?? '';
    const limit = Math.max(1, Math.min(30, Math.round(params.limit ?? 15)));
    const schema = await this.ragIndexer.checkSchemaReady();
    const profile = this.embeddingService.getActiveProfile();

    if (!keyword || !schema.schemaReady || !profile) {
      return this.tourismService.searchPublicForAi(params);
    }

    let queryVector: number[];
    try {
      queryVector = await this.embeddingService.embedQuery(keyword, signal);
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : 'Embedding query error';
      this.logger.warn(
        `Tourism hybrid search fell back to lexical: ${redactAiSecrets(msg, this.config).slice(0, 180)}`,
      );
      const fallback = await this.tourismService.searchPublicForAi(params);
      return {
        ...fallback,
        retrievalMode: 'postgis_lexical_fallback',
      };
    }

    const vectorLiteral = formatPgVectorLiteral(queryVector);
    const radiusKm = Math.max(0.1, Math.min(100, Number(params.radiusKm ?? 25)));
    const radiusMeters = radiusKm * 1000;
    const args: unknown[] = [
      profile.providerId,
      profile.modelName,
      profile.dimensions,
      vectorLiteral,
    ];
    const bind = (v: unknown) => {
      args.push(v);
      return `$${args.length}`;
    };

    const where: string[] = [
      "d.source_type = 'tourism'",
      'd.embedding_provider = $1',
      'd.embedding_model = $2',
      'd.dimensions = $3',
      'd.is_public = true',
      'd.embedding IS NOT NULL',
      // Mandatory live permission re-check against source table
      "p.publication_status = 'PUBLISHED'",
    ];

    let distanceSelect = 'NULL::float8 AS "distanceKm"';
    if (hasValidPoint(params.lat, params.lng)) {
      const lngParam = bind(params.lng);
      const latParam = bind(params.lat);
      const radiusParam = bind(radiusMeters);
      const originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}, ${latParam}), 4326)::geography`;
      where.push('f.location IS NOT NULL');
      where.push(`ST_DWithin(f.location::geography, ${originExpr}, ${radiusParam})`);
      distanceSelect = `ROUND((ST_Distance(f.location::geography, ${originExpr}) / 1000)::numeric, 2)::float8 AS "distanceKm"`;
    } else if (
      Array.isArray(params.bbox) &&
      params.bbox.length === 4 &&
      params.bbox.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      where.push(
        `ST_Intersects(f.location, ST_MakeEnvelope(${params.bbox.map(bind).join(',')}, 4326))`,
      );
    }

    const categoryCode = params.categoryCode?.trim();
    if (categoryCode && categoryCode !== 'all') {
      const catParam = bind(categoryCode);
      where.push(
        `EXISTS (SELECT 1 FROM tourism_place_categories pc JOIN tourism_categories tc ON tc.id = pc.category_id WHERE pc.place_id = p.id AND tc.code = ${catParam} AND tc.is_active = true)`,
      );
    }

    const tourismProvince = params.province?.trim();
    if (tourismProvince) {
      const extensions = await this.getLexicalExtensions();
      const areaSql = buildAreaFilterSql({
        expr: "coalesce(f.administrative_area::text,'') || ' ' || coalesce(f.address,'')",
        area: tourismProvince,
        extensions,
        bind,
      });
      if (areaSql) {
        where.push(areaSql);
      }
    }

    const vecLimitParam = bind(Math.max(limit, 20));
    const [vectorRows, lexicalRes] = await Promise.all([
      this.dataSource.query(
        `SELECT
           p.*,
           ${TOURISM_PROFILE_SELECT} AS profile,
           COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.code) FROM tourism_categories c JOIN tourism_place_categories pc ON pc.category_id = c.id WHERE pc.place_id = p.id), '[]'::jsonb) AS categories,
           COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.sort_order, a.id) FROM tourism_media a WHERE a.place_id = p.id), '[]'::jsonb) AS media,
           ${distanceSelect},
           GREATEST(0, 1 - (d.embedding <=> $4::vector))::float8 AS "vectorScore"
         FROM ai_search_documents d
         JOIN tourism_places p ON p.id = d.source_id
         JOIN tourism_place_profiles f ON f.place_id = p.id
         WHERE ${where.join(' AND ')}
         ORDER BY (d.embedding <=> $4::vector) ASC, p.id ASC
         LIMIT ${vecLimitParam}`,
        args,
      ),
      this.tourismService.searchPublicForAi({
        ...params,
        limit: Math.max(limit, 20),
      }),
    ]);

    const typedVectorRows = Array.isArray(vectorRows) ? vectorRows : [];
    const lexicalFeatures = Array.isArray(lexicalRes?.features)
      ? lexicalRes.features
      : [];

    if (typedVectorRows.length === 0) {
      const hasAnyIndexed = await this.hasIndexedModelDocuments(
        'tourism',
        profile.providerId,
        profile.modelName,
        profile.dimensions,
      );
      if (!hasAnyIndexed) {
        return {
          features: lexicalFeatures.slice(0, limit),
          total: Math.min(lexicalFeatures.length, limit),
          retrievalMode: 'postgis_lexical',
        };
      }
    }

    const vectorEntries = typedVectorRows.map((row: any) => ({
      item: {
        ...publicFeature(row),
        distanceKm: row.distanceKm ?? null,
      },
      vectorScore: Number(row.vectorScore ?? 0),
    }));

    const merged = mergeRankedItems(vectorEntries, lexicalFeatures, limit);
    return {
      features: merged,
      total: merged.length,
      retrievalMode: 'hybrid_vector',
    };
  }

  async searchServices(
    params: ServiceAiSearchParams = {},
    signal?: AbortSignal,
  ): Promise<{
    items: any[];
    count: number;
    mode: 'planning' | 'realtime';
    retrievalMode: RetrievalMode;
  }> {
    const mode: 'planning' | 'realtime' =
      params.mode === 'realtime' ? 'realtime' : 'planning';
    const keyword = params.keyword?.trim() ?? '';
    const limit = Math.max(1, Math.min(30, Math.round(params.limit ?? 15)));
    const schema = await this.ragIndexer.checkSchemaReady();
    const profile = this.embeddingService.getActiveProfile();

    if (!keyword || !schema.schemaReady || !profile) {
      return this.servicesService.searchCatalogForPlanning(params);
    }

    let queryVector: number[];
    try {
      queryVector = await this.embeddingService.embedQuery(keyword, signal);
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : 'Embedding query error';
      this.logger.warn(
        `Service hybrid search fell back to lexical: ${redactAiSecrets(msg, this.config).slice(0, 180)}`,
      );
      const fallback = await this.servicesService.searchCatalogForPlanning(params);
      return {
        ...fallback,
        retrievalMode: 'postgis_lexical_fallback',
      };
    }

    let onlineIds: string[] = [];
    try {
      onlineIds = (await this.onlinePresence?.visibleIds()) ?? [];
    } catch {
      onlineIds = [];
    }

    if (mode === 'realtime' && onlineIds.length === 0) {
      return {
        items: [],
        count: 0,
        mode,
        retrievalMode: 'hybrid_vector',
      };
    }

    const vectorLiteral = formatPgVectorLiteral(queryVector);
    const radiusKm = Math.max(0.1, Math.min(100, Number(params.radiusKm ?? 25)));
    const radiusMeters = radiusKm * 1000;
    const args: unknown[] = [
      profile.providerId,
      profile.modelName,
      profile.dimensions,
      vectorLiteral,
      onlineIds,
    ];
    const bind = (v: unknown) => {
      args.push(v);
      return `$${args.length}`;
    };

    const pointGeo = this.serviceLocationPoint(true);
    const pointGeom = this.serviceLocationPoint(false);

    const where: string[] = [
      "d.source_type = 'service'",
      'd.embedding_provider = $1',
      'd.embedding_model = $2',
      'd.dimensions = $3',
      'd.is_public = true',
      'd.embedding IS NOT NULL',
      // Mandatory live visibility re-check against source tables
      's.deleted_at IS NULL',
      "s.approval_status = 'APPROVED'",
      '(s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until <= NOW()))',
      "u.status = 'ACTIVE'",
      'u.deleted_at IS NULL',
      'st.is_active = true',
      'sc.is_active = true',
    ];

    if (mode === 'realtime') {
      where.push('s.id = ANY($5::uuid[])');
    }

    let distanceSelect = 'NULL::float8 AS "distanceKm"';
    if (hasValidPoint(params.lat, params.lng)) {
      const lngParam = bind(params.lng);
      const latParam = bind(params.lat);
      const radiusParam = bind(radiusMeters);
      const originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}, ${latParam}), 4326)::geography`;
      where.push(`${pointGeo} IS NOT NULL`);
      where.push(`ST_DWithin(${pointGeo}, ${originExpr}, ${radiusParam})`);
      distanceSelect = `ROUND((ST_Distance(${pointGeo}, ${originExpr}) / 1000)::numeric, 2)::float8 AS "distanceKm"`;
    }

    const catSlug = params.categorySlug?.trim();
    if (catSlug && catSlug !== 'all') {
      const catParam = bind(catSlug);
      where.push(`(sc.slug = ${catParam} OR st.slug = ${catParam})`);
    }

    const serviceProvince = params.province?.trim();
    if (serviceProvince) {
      const extensions = await this.getLexicalExtensions();
      const areaSql = buildAreaFilterSql({
        expr: "coalesce(pub.address, s.address, '') || ' ' || coalesce(pub.connection_details->>'serviceArea', '')",
        area: serviceProvince,
        extensions,
        bind,
      });
      if (areaSql) {
        where.push(areaSql);
      }
    }

    if (
      typeof params.maxPrice === 'number' &&
      Number.isFinite(params.maxPrice) &&
      params.maxPrice >= 0
    ) {
      const priceParam = bind(params.maxPrice);
      where.push(
        `((pub.connection_details->>'priceFrom') IS NULL OR ((pub.connection_details->>'priceFrom') ~ '^[0-9]+(\\.[0-9]+)?$' AND (pub.connection_details->>'priceFrom')::numeric <= ${priceParam}))`,
      );
    }

    const vecLimitParam = bind(Math.max(limit, 20));
    const [vectorRows, lexicalRes] = await Promise.all([
      this.dataSource.query(
        `SELECT
           s.id,
           COALESCE(pub.name, s.name) AS name,
           COALESCE(pub.description, s.description) AS description,
           COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
           COALESCE(pub.phone, s.phone) AS phone,
           COALESCE(pub.website, s.website) AS website,
           COALESCE(pub.address, s.address) AS address,
           COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
           COALESCE(pub.background_url, s.background_url) AS "coverImageUrl",
           CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
           ST_Y(${pointGeom})::float8 AS latitude,
           ST_X(${pointGeom})::float8 AS longitude,
           COALESCE(s.is_active, false) AS "isActive",
           (s.id = ANY($5::uuid[])) AS "currentlyOnline",
           CASE
             WHEN s.id = ANY($5::uuid[])
               THEN COALESCE(sp.status::text, 'AVAILABLE')
             ELSE 'OFFLINE'
           END AS "operatingStatus",
           st.slug AS "serviceTypeSlug",
           st.name AS "serviceTypeName",
           sc.slug AS "categorySlug",
           sc.name AS "categoryName",
           ${distanceSelect},
           GREATEST(0, 1 - (d.embedding <=> $4::vector))::float8 AS "vectorScore"
         FROM ai_search_documents d
         JOIN services s ON s.id = d.source_id
         JOIN users u ON u.id = s.owner_id
         LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
         JOIN service_types st ON st.id = s.service_type_id
         JOIN service_categories sc ON sc.id = st.category_id
         LEFT JOIN service_presence sp ON sp.service_id = s.id
         WHERE ${where.join(' AND ')}
         ORDER BY (d.embedding <=> $4::vector) ASC, "currentlyOnline" DESC, s.id ASC
         LIMIT ${vecLimitParam}`,
        args,
      ),
      this.servicesService.searchCatalogForPlanning({
        ...params,
        limit: Math.max(limit, 20),
      }),
    ]);

    const typedVectorRows = Array.isArray(vectorRows) ? vectorRows : [];
    const lexicalItems = Array.isArray(lexicalRes?.items) ? lexicalRes.items : [];

    if (typedVectorRows.length === 0) {
      const hasAnyIndexed = await this.hasIndexedModelDocuments(
        'service',
        profile.providerId,
        profile.modelName,
        profile.dimensions,
      );
      if (!hasAnyIndexed) {
        return {
          items: lexicalItems.slice(0, limit),
          count: Math.min(lexicalItems.length, limit),
          mode,
          retrievalMode: 'postgis_lexical',
        };
      }
    }

    const MIN_PURE_VECTOR_SCORE = 0.58;
    const vectorEntries = typedVectorRows
      .map((row: any) => ({
        item: row,
        vectorScore: Number(row.vectorScore ?? 0),
      }))
      .filter(
        (entry) =>
          lexicalItems.length > 0 || entry.vectorScore >= MIN_PURE_VECTOR_SCORE,
      );

    const merged = mergeRankedItems(vectorEntries, lexicalItems, limit);
    return {
      items: merged,
      count: merged.length,
      mode,
      retrievalMode: 'hybrid_vector',
    };
  }
}
