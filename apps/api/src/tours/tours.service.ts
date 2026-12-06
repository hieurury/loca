import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ServicesService } from '../services/services.service.js';
import { TourismService } from '../tourism/tourism.service.js';
import { OnlinePresenceService } from '../tracking/online-presence.service.js';
import { SimulationState } from '../tracking/simulation-state.js';
import type {
  CreateTourPlanDto,
  ListTourPlansQueryDto,
  StoredTourDaySnapshot,
  StoredTourStopSnapshot,
  TourCatalogItem,
  TourCatalogSearchQueryDto,
  TourDayInputDto,
  TourDayItem,
  TourPlanDetail,
  TourPlanSource,
  TourPlanStatus,
  TourPlanSummary,
  TourStopEntityType,
  TourStopPeriod,
  UpdateTourPlanDto,
} from './tours.dto.js';

interface ResolvedPublicEntity {
  entityType: TourStopEntityType;
  id: string;
  name: string;
  address: string | null;
  categoryName: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl: string | null;
  currentlyOnline?: boolean;
}

interface TourPlanRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  area_name: string | null;
  source: TourPlanSource;
  status: TourPlanStatus;
  days_count: number;
  stops_count: number;
  days_json: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}

const VALID_PERIODS = new Set<TourStopPeriod>([
  'morning',
  'noon',
  'afternoon',
  'evening',
  'any',
]);

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? ' ' : value[i];
  }
  const cleaned = out.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).trimEnd();
}

function sanitizeThumbnailUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }
  return null;
}

function parseCoordinates(raw: unknown): [number, number] | null {
  if (
    Array.isArray(raw) &&
    raw.length >= 2 &&
    typeof raw[0] === 'number' &&
    typeof raw[1] === 'number' &&
    Number.isFinite(raw[0]) &&
    Number.isFinite(raw[1]) &&
    Math.abs(raw[0]) <= 180 &&
    Math.abs(raw[1]) <= 90
  ) {
    return [raw[0], raw[1]];
  }
  return null;
}

function extractTourismThumbnailFromMedia(media: unknown): string | null {
  if (!Array.isArray(media) || media.length === 0) return null;
  const cover = media.find(
    (item: any) => item?.is_cover && sanitizeThumbnailUrl(item?.url),
  );
  if (cover) return sanitizeThumbnailUrl(cover.url);
  for (const item of media) {
    const safe = sanitizeThumbnailUrl((item as any)?.url);
    if (safe) return safe;
  }
  return null;
}

function normalizePeriod(raw: unknown): TourStopPeriod {
  if (typeof raw === 'string' && VALID_PERIODS.has(raw as TourStopPeriod)) {
    return raw as TourStopPeriod;
  }
  return 'any';
}

function parseStoredDays(raw: unknown): StoredTourDaySnapshot[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const days: StoredTourDaySnapshot[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const dayObj = list[i] as Record<string, unknown> | null;
    if (!dayObj || typeof dayObj !== 'object') continue;
    const rawStops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    const stops: StoredTourStopSnapshot[] = [];
    for (let j = 0; j < rawStops.length; j += 1) {
      const s = rawStops[j] as Record<string, unknown> | null;
      if (!s || typeof s !== 'object') continue;
      const entityType =
        s.entityType === 'tourism' || s.entityType === 'service'
          ? s.entityType
          : null;
      const entityId = typeof s.entityId === 'string' ? s.entityId.trim() : '';
      if (!entityType || !entityId) continue;
      stops.push({
        order: j + 1,
        period: normalizePeriod(s.period),
        entityType,
        entityId,
        name: sanitizeText(s.name, 200) || 'Điểm dừng',
        address: sanitizeText(s.address, 250) || null,
        categoryName: sanitizeText(s.categoryName, 120) || null,
        coordinates: parseCoordinates(s.coordinates),
        thumbnailUrl: sanitizeThumbnailUrl(s.thumbnailUrl),
        note: sanitizeText(s.note, 260),
      });
    }
    days.push({
      day: i + 1,
      title: sanitizeText(dayObj.title, 160) || `Ngày ${i + 1}`,
      stops,
    });
  }
  return days;
}

function toIsoString(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function summarizeStoredDays(days: StoredTourDaySnapshot[]): {
  previewThumbnailUrl: string | null;
  previewStopNames: string[];
} {
  let previewThumbnailUrl: string | null = null;
  const previewStopNames: string[] = [];
  for (const day of days) {
    for (const stop of day.stops) {
      if (!previewThumbnailUrl && stop.thumbnailUrl) {
        previewThumbnailUrl = stop.thumbnailUrl;
      }
      if (previewStopNames.length < 4 && stop.name) {
        previewStopNames.push(stop.name);
      }
    }
  }
  return { previewThumbnailUrl, previewStopNames };
}

function isUndefinedTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; driverError?: { code?: unknown } };
  return rec.code === '42P01' || rec.driverError?.code === '42P01';
}

@Injectable()
export class ToursService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(TourismService) private readonly tourismService: TourismService,
    @Inject(ServicesService) private readonly servicesService: ServicesService,
    @Optional()
    @Inject(OnlinePresenceService)
    private readonly onlinePresence?: OnlinePresenceService,
    @Optional()
    @Inject(SimulationState)
    private readonly simulation?: SimulationState,
  ) {}

  private handleDbError(err: unknown): never {
    if (isUndefinedTableError(err)) {
      throw new ServiceUnavailableException({
        code: 'TOUR_SCHEMA_NOT_READY',
        message:
          'Bảng dữ liệu chuyến tham quan chưa được khởi tạo. Vui lòng áp dụng migration 20261129_tour_plans.sql.',
      });
    }
    throw err;
  }

  private servicePointGeomSql(): string {
    const fallback =
      'COALESCE(pub.base_location::geometry, s.base_location::geometry, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location::geometry END)';
    return this.simulation?.pointSql(fallback, true) ?? fallback;
  }

  private async resolvePublicEntities(
    refs: Array<{ entityType: TourStopEntityType; entityId: string }>,
  ): Promise<Map<string, ResolvedPublicEntity>> {
    const tourismIds = Array.from(
      new Set(
        refs
          .filter((r) => r.entityType === 'tourism')
          .map((r) => r.entityId),
      ),
    );
    const serviceIds = Array.from(
      new Set(
        refs
          .filter((r) => r.entityType === 'service')
          .map((r) => r.entityId),
      ),
    );

    const resolved = new Map<string, ResolvedPublicEntity>();

    const [tourismRows, serviceRows, onlineIds] = await Promise.all([
      tourismIds.length > 0
        ? this.dataSource.query(
            `SELECT
              p.id,
              f.name,
              f.address,
              ST_X(COALESCE(f.entrance_location, f.location))::float8 AS lng,
              ST_Y(COALESCE(f.entrance_location, f.location))::float8 AS lat,
              COALESCE(
                (SELECT string_agg(c.name, ' · ' ORDER BY c.code)
                 FROM tourism_categories c
                 JOIN tourism_place_categories pc ON pc.category_id = c.id
                 WHERE pc.place_id = p.id AND c.is_active = true),
                NULL
              ) AS "categoryName",
              COALESCE(
                (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.sort_order, a.id)
                 FROM tourism_media a
                 WHERE a.place_id = p.id),
                '[]'::jsonb
              ) AS media
            FROM tourism_places p
            JOIN tourism_place_profiles f ON f.place_id = p.id
            WHERE p.id = ANY($1::uuid[])
              AND p.publication_status = 'PUBLISHED'`,
            [tourismIds],
          )
        : Promise.resolve([]),
      serviceIds.length > 0
        ? this.dataSource.query(
            `SELECT
              s.id,
              COALESCE(pub.name, s.name) AS name,
              COALESCE(pub.address, s.address) AS address,
              COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
              COALESCE(pub.background_url, s.background_url) AS "coverImageUrl",
              COALESCE(st.name, sc.name) AS "categoryName",
              ST_X(${this.servicePointGeomSql()})::float8 AS lng,
              ST_Y(${this.servicePointGeomSql()})::float8 AS lat
            FROM services s
            JOIN users u ON u.id = s.owner_id
            LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
            JOIN service_types st ON st.id = s.service_type_id
            JOIN service_categories sc ON sc.id = st.category_id
            LEFT JOIN service_presence sp ON sp.service_id = s.id
            WHERE s.id = ANY($1::uuid[])
              AND s.deleted_at IS NULL
              AND s.approval_status = 'APPROVED'
              AND (s.suspended_until IS NULL OR s.suspended_until <= NOW())
              AND u.status = 'ACTIVE'
              AND u.deleted_at IS NULL
              AND st.is_active = true
              AND sc.is_active = true`,
            [serviceIds],
          )
        : Promise.resolve([]),
      serviceIds.length > 0
        ? (this.onlinePresence
            ?.visibleIds()
            .catch(() => [] as string[]) ?? Promise.resolve([] as string[]))
        : Promise.resolve([] as string[]),
    ]);

    const onlineSet = new Set(onlineIds);

    for (const row of tourismRows as any[]) {
      const coords =
        typeof row.lng === 'number' &&
        typeof row.lat === 'number' &&
        Number.isFinite(row.lng) &&
        Number.isFinite(row.lat)
          ? ([row.lng, row.lat] as [number, number])
          : null;
      resolved.set(`tourism:${row.id}`, {
        entityType: 'tourism',
        id: row.id,
        name: sanitizeText(row.name, 200) || 'Địa điểm du lịch',
        address: sanitizeText(row.address, 250) || null,
        categoryName: sanitizeText(row.categoryName, 120) || 'Điểm du lịch',
        coordinates: coords,
        thumbnailUrl: extractTourismThumbnailFromMedia(row.media),
      });
    }

    for (const row of serviceRows as any[]) {
      const coords =
        typeof row.lng === 'number' &&
        typeof row.lat === 'number' &&
        Number.isFinite(row.lng) &&
        Number.isFinite(row.lat)
          ? ([row.lng, row.lat] as [number, number])
          : null;
      resolved.set(`service:${row.id}`, {
        entityType: 'service',
        id: row.id,
        name: sanitizeText(row.name, 200) || 'Dịch vụ địa phương',
        address: sanitizeText(row.address, 250) || null,
        categoryName: sanitizeText(row.categoryName, 120) || 'Dịch vụ LOCA',
        coordinates: coords,
        thumbnailUrl:
          sanitizeThumbnailUrl(row.avatarUrl) ??
          sanitizeThumbnailUrl(row.coverImageUrl),
        currentlyOnline: onlineSet.has(row.id),
      });
    }

    return resolved;
  }

  private async normalizeAndValidateDays(daysInput: TourDayInputDto[]): Promise<{
    days: StoredTourDaySnapshot[];
    daysCount: number;
    stopsCount: number;
    resolvedMap: Map<string, ResolvedPublicEntity>;
  }> {
    const allRefs: Array<{ entityType: TourStopEntityType; entityId: string }> =
      [];
    for (const day of daysInput) {
      for (const stop of day.stops ?? []) {
        allRefs.push({
          entityType: stop.entityType,
          entityId: stop.entityId,
        });
      }
    }

    if (allRefs.length === 0) {
      throw new BadRequestException(
        'Chuyến tham quan cần có ít nhất 1 điểm dừng.',
      );
    }

    const resolvedMap = await this.resolvePublicEntities(allRefs);
    const missingIds: string[] = [];
    for (const ref of allRefs) {
      if (!resolvedMap.has(`${ref.entityType}:${ref.entityId}`)) {
        missingIds.push(ref.entityId);
      }
    }

    if (missingIds.length > 0) {
      throw new BadRequestException(
        `Một số điểm dừng không tồn tại hoặc hiện không được công khai trên LOCA (${Array.from(new Set(missingIds)).slice(0, 3).join(', ')}).`,
      );
    }

    const normalizedDays: StoredTourDaySnapshot[] = [];
    let stopsCount = 0;

    for (let i = 0; i < daysInput.length; i += 1) {
      const rawDay = daysInput[i]!;
      const stops: StoredTourStopSnapshot[] = [];
      for (let j = 0; j < (rawDay.stops ?? []).length; j += 1) {
        const rawStop = rawDay.stops[j]!;
        const entity = resolvedMap.get(
          `${rawStop.entityType}:${rawStop.entityId}`,
        )!;
        stopsCount += 1;
        stops.push({
          order: j + 1,
          period: normalizePeriod(rawStop.period),
          entityType: entity.entityType,
          entityId: entity.id,
          name: entity.name,
          address: entity.address,
          categoryName: entity.categoryName,
          coordinates: entity.coordinates,
          thumbnailUrl: entity.thumbnailUrl,
          note: sanitizeText(rawStop.note ?? '', 260),
        });
      }
      normalizedDays.push({
        day: i + 1,
        title: sanitizeText(rawDay.title, 160) || `Ngày ${i + 1}`,
        stops,
      });
    }

    return {
      days: normalizedDays,
      daysCount: normalizedDays.length,
      stopsCount,
      resolvedMap,
    };
  }

  private toSummary(row: TourPlanRow): TourPlanSummary {
    const storedDays = parseStoredDays(row.days_json);
    const { previewThumbnailUrl, previewStopNames } =
      summarizeStoredDays(storedDays);
    return {
      id: row.id,
      title: row.title,
      description: row.description ?? null,
      areaName: row.area_name ?? null,
      source: row.source === 'AI' ? 'AI' : 'MANUAL',
      status: row.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
      daysCount: Number(row.days_count ?? storedDays.length),
      stopsCount: Number(row.stops_count ?? 0),
      previewThumbnailUrl,
      previewStopNames,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    };
  }

  private toDetail(
    row: TourPlanRow,
    resolvedMap: Map<string, ResolvedPublicEntity>,
  ): TourPlanDetail {
    const storedDays = parseStoredDays(row.days_json);
    const enrichedDays: TourDayItem[] = storedDays.map((day) => ({
      day: day.day,
      title: day.title,
      stops: day.stops.map((stop) => {
        const live = resolvedMap.get(`${stop.entityType}:${stop.entityId}`);
        if (live) {
          return {
            order: stop.order,
            period: stop.period,
            entityType: stop.entityType,
            entityId: stop.entityId,
            name: live.name,
            address: live.address,
            categoryName: live.categoryName,
            coordinates: live.coordinates ?? stop.coordinates,
            thumbnailUrl: live.thumbnailUrl ?? stop.thumbnailUrl,
            ...(stop.entityType === 'service'
              ? { currentlyOnline: Boolean(live.currentlyOnline) }
              : {}),
            available: true,
            note: stop.note,
          };
        }
        return {
          ...stop,
          ...(stop.entityType === 'service' ? { currentlyOnline: false } : {}),
          available: false,
        };
      }),
    }));

    let previewThumbnailUrl: string | null = null;
    const previewStopNames: string[] = [];
    for (const day of enrichedDays) {
      for (const stop of day.stops) {
        if (!previewThumbnailUrl && stop.thumbnailUrl) {
          previewThumbnailUrl = stop.thumbnailUrl;
        }
        if (previewStopNames.length < 4 && stop.name) {
          previewStopNames.push(stop.name);
        }
      }
    }

    return {
      id: row.id,
      title: row.title,
      description: row.description ?? null,
      areaName: row.area_name ?? null,
      source: row.source === 'AI' ? 'AI' : 'MANUAL',
      status: row.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
      daysCount: Number(row.days_count ?? enrichedDays.length),
      stopsCount: Number(row.stops_count ?? 0),
      previewThumbnailUrl,
      previewStopNames,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
      days: enrichedDays,
    };
  }

  async listMine(
    ownerId: string,
    query: ListTourPlansQueryDto = {},
  ): Promise<{ items: TourPlanSummary[]; total: number }> {
    const limit = Math.max(1, Math.min(50, Math.round(query.limit ?? 30)));
    const where: string[] = ['owner_id = $1', 'deleted_at IS NULL'];
    const args: unknown[] = [ownerId];

    if (query.status && query.status !== 'ALL') {
      args.push(query.status);
      where.push(`status = $${args.length}`);
    }
    if (query.source) {
      args.push(query.source);
      where.push(`source = $${args.length}`);
    }
    args.push(limit);

    try {
      const rows = (await this.dataSource.query(
        `SELECT id, owner_id, title, description, area_name, source, status,
                days_count, stops_count, days_json, created_at, updated_at
         FROM tour_plans
         WHERE ${where.join(' AND ')}
         ORDER BY updated_at DESC, created_at DESC
         LIMIT $${args.length}`,
        args,
      )) as TourPlanRow[];

      const items = rows.map((row) => this.toSummary(row));
      return { items, total: items.length };
    } catch (err) {
      this.handleDbError(err);
    }
  }

  async getById(ownerId: string, id: string): Promise<TourPlanDetail> {
    let row: TourPlanRow | undefined;
    try {
      const rows = (await this.dataSource.query(
        `SELECT id, owner_id, title, description, area_name, source, status,
                days_count, stops_count, days_json, created_at, updated_at
         FROM tour_plans
         WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL`,
        [id, ownerId],
      )) as TourPlanRow[];
      row = rows[0];
    } catch (err) {
      this.handleDbError(err);
    }

    if (!row) {
      throw new NotFoundException('Không tìm thấy chuyến tham quan này.');
    }

    const storedDays = parseStoredDays(row.days_json);
    const refs = storedDays.flatMap((d) =>
      d.stops.map((s) => ({ entityType: s.entityType, entityId: s.entityId })),
    );
    const resolvedMap = await this.resolvePublicEntities(refs);
    return this.toDetail(row, resolvedMap);
  }

  async create(
    ownerId: string,
    dto: CreateTourPlanDto,
  ): Promise<TourPlanDetail> {
    const title = sanitizeText(dto.title, 160);
    if (!title) {
      throw new BadRequestException('Vui lòng nhập tên chuyến tham quan.');
    }
    const description = sanitizeText(dto.description ?? '', 1000) || null;
    const areaName = sanitizeText(dto.areaName ?? '', 120) || null;
    const source: TourPlanSource = dto.source === 'AI' ? 'AI' : 'MANUAL';

    const { days, daysCount, stopsCount, resolvedMap } =
      await this.normalizeAndValidateDays(dto.days);

    try {
      const [inserted] = (await this.dataSource.query(
        `INSERT INTO tour_plans (
           owner_id, title, description, area_name, source, status,
           days_count, stops_count, days_json
         )
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7, $8::jsonb)
         RETURNING id, owner_id, title, description, area_name, source, status,
                   days_count, stops_count, days_json, created_at, updated_at`,
        [
          ownerId,
          title,
          description,
          areaName,
          source,
          daysCount,
          stopsCount,
          JSON.stringify(days),
        ],
      )) as TourPlanRow[];

      return this.toDetail(inserted!, resolvedMap);
    } catch (err) {
      this.handleDbError(err);
    }
  }

  async update(
    ownerId: string,
    id: string,
    dto: UpdateTourPlanDto,
  ): Promise<TourPlanDetail> {
    let existing: TourPlanRow | undefined;
    try {
      const rows = (await this.dataSource.query(
        `SELECT id, owner_id, title, description, area_name, source, status,
                days_count, stops_count, days_json, created_at, updated_at
         FROM tour_plans
         WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL`,
        [id, ownerId],
      )) as TourPlanRow[];
      existing = rows[0];
    } catch (err) {
      this.handleDbError(err);
    }

    if (!existing) {
      throw new NotFoundException(
        'Không tìm thấy chuyến tham quan để cập nhật.',
      );
    }

    const nextTitle =
      dto.title !== undefined ? sanitizeText(dto.title, 160) : existing.title;
    if (!nextTitle) {
      throw new BadRequestException(
        'Tên chuyến tham quan không được để trống.',
      );
    }
    const nextDescription =
      dto.description !== undefined
        ? sanitizeText(dto.description, 1000) || null
        : existing.description;
    const nextAreaName =
      dto.areaName !== undefined
        ? sanitizeText(dto.areaName, 120) || null
        : existing.area_name;
    const nextStatus: TourPlanStatus =
      dto.status === 'ACTIVE' || dto.status === 'ARCHIVED'
        ? dto.status
        : existing.status;

    let nextDaysJson = parseStoredDays(existing.days_json);
    let nextDaysCount = Number(existing.days_count);
    let nextStopsCount = Number(existing.stops_count);
    let resolvedMap: Map<string, ResolvedPublicEntity>;

    if (dto.days !== undefined) {
      const normalized = await this.normalizeAndValidateDays(dto.days);
      nextDaysJson = normalized.days;
      nextDaysCount = normalized.daysCount;
      nextStopsCount = normalized.stopsCount;
      resolvedMap = normalized.resolvedMap;
    } else {
      const refs = nextDaysJson.flatMap((d) =>
        d.stops.map((s) => ({
          entityType: s.entityType,
          entityId: s.entityId,
        })),
      );
      resolvedMap = await this.resolvePublicEntities(refs);
    }

    try {
      const [updated] = (await this.dataSource.query(
        `UPDATE tour_plans
         SET title = $1,
             description = $2,
             area_name = $3,
             status = $4,
             days_count = $5,
             stops_count = $6,
             days_json = $7::jsonb,
             updated_at = NOW()
         WHERE id = $8 AND owner_id = $9 AND deleted_at IS NULL
         RETURNING id, owner_id, title, description, area_name, source, status,
                   days_count, stops_count, days_json, created_at, updated_at`,
        [
          nextTitle,
          nextDescription,
          nextAreaName,
          nextStatus,
          nextDaysCount,
          nextStopsCount,
          JSON.stringify(nextDaysJson),
          id,
          ownerId,
        ],
      )) as TourPlanRow[];

      if (!updated) {
        throw new NotFoundException(
          'Không tìm thấy chuyến tham quan để cập nhật.',
        );
      }

      return this.toDetail(updated, resolvedMap);
    } catch (err) {
      this.handleDbError(err);
    }
  }

  async remove(
    ownerId: string,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    try {
      const rows = (await this.dataSource.query(
        `UPDATE tour_plans
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
         RETURNING id`,
        [id, ownerId],
      )) as Array<{ id: string }>;

      if (!rows[0]) {
        throw new NotFoundException('Không tìm thấy chuyến tham quan để xóa.');
      }
      return { deleted: true, id: rows[0].id };
    } catch (err) {
      this.handleDbError(err);
    }
  }

  async searchCatalog(
    query: TourCatalogSearchQueryDto = {},
  ): Promise<{ items: TourCatalogItem[] }> {
    const kind = query.kind ?? 'all';
    const categorySlug = sanitizeText(query.categorySlug ?? '', 80) || undefined;
    const includeUtility = Boolean(query.includeUtility);
    const utilitySlugs = new Set(['van-tai', 'sua-chua-cuu-ho', 'di-chuyen']);
    const limit = Math.max(1, Math.min(20, Math.round(query.limit ?? 12)));
    const keyword = sanitizeText(query.q ?? '', 120) || undefined;
    const hasCoords =
      typeof query.lat === 'number' &&
      typeof query.lng === 'number' &&
      Number.isFinite(query.lat) &&
      Number.isFinite(query.lng);
    const radiusKm = query.radiusKm ?? 30;
    const perSourceLimit = kind === 'all' ? Math.ceil(limit / 2) + 4 : Math.min(30, limit + 8);

    const [tourismRes, servicesRes] = await Promise.all([
      kind !== 'service' && !includeUtility
        ? this.tourismService
            .searchPublicForAi({
              keyword,
              ...(hasCoords ? { lat: query.lat, lng: query.lng, radiusKm } : {}),
              limit: perSourceLimit,
            })
            .catch(() => ({ features: [] }))
        : Promise.resolve({ features: [] }),
      kind !== 'tourism'
        ? this.servicesService
            .searchCatalogForPlanning({
              keyword,
              categorySlug,
              mode: 'planning',
              ...(hasCoords ? { lat: query.lat, lng: query.lng, radiusKm } : {}),
              limit: perSourceLimit,
            })
            .catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] }),
    ]);

    const items: TourCatalogItem[] = [];

    for (const f of (tourismRes.features ?? []) as any[]) {
      const props = f.properties ?? {};
      const coords = parseCoordinates(f.geometry?.coordinates);
      const cats = Array.isArray(props.categories)
        ? props.categories
            .map((c: any) => c?.name)
            .filter(Boolean)
            .join(' · ')
        : null;
      items.push({
        entityType: 'tourism',
        id: f.id,
        name: sanitizeText(props.name, 200) || 'Địa điểm du lịch',
        address: sanitizeText(props.address, 250) || null,
        categoryName: sanitizeText(cats, 120) || 'Điểm du lịch',
        coordinates: coords,
        thumbnailUrl: extractTourismThumbnailFromMedia(props.media),
        distanceKm: typeof f.distanceKm === 'number' ? f.distanceKm : null,
      });
    }

    for (const s of (servicesRes.items ?? []) as any[]) {
      const catSlug = sanitizeText(s.categorySlug, 80) || null;
      const isUtility = Boolean(catSlug && utilitySlugs.has(catSlug));
      if (includeUtility) {
        if (!categorySlug && !isUtility) continue;
      } else if (!categorySlug && isUtility) {
        continue;
      }
      const coords =
        typeof s.longitude === 'number' &&
        typeof s.latitude === 'number' &&
        Number.isFinite(s.longitude) &&
        Number.isFinite(s.latitude)
          ? ([s.longitude, s.latitude] as [number, number])
          : null;
      items.push({
        entityType: 'service',
        id: s.id,
        name: sanitizeText(s.name, 200) || 'Dịch vụ LOCA',
        address: sanitizeText(s.address, 250) || null,
        categorySlug: catSlug,
        categoryName:
          sanitizeText(s.serviceTypeName || s.categoryName, 120) ||
          'Dịch vụ LOCA',
        serviceTypeName: sanitizeText(s.serviceTypeName, 120) || null,
        coordinates: coords,
        thumbnailUrl:
          sanitizeThumbnailUrl(s.avatarUrl) ??
          sanitizeThumbnailUrl(s.coverImageUrl),
        currentlyOnline: Boolean(s.currentlyOnline),
        distanceKm: typeof s.distanceKm === 'number' ? s.distanceKm : null,
      });
    }

    items.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return a.name.localeCompare(b.name, 'vi');
    });

    return { items: items.slice(0, limit) };
  }
}
