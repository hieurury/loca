import { tool, type StructuredToolInterface } from '@langchain/core/tools';
import { z } from 'zod';
import type { AccountLocationService } from '../../auth/account-location.service.js';
import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy.js';
import type { ConnectionsService } from '../../connections/connections.service.js';
import type { FeedbackService } from '../../feedback/feedback.service.js';
import type { MapService } from '../../map/map.service.js';
import type { BookingService } from '../../service-requests/booking.service.js';
import type { ServicesService } from '../../services/services.service.js';
import type { TourismService } from '../../tourism/tourism.service.js';
import type { TourPlanDetail } from '../../tours/tours.dto.js';
import type { ToursService } from '../../tours/tours.service.js';
import type { HybridRetrieverService } from '../rag/hybrid-retriever.service.js';
import {
  extractProvinceFromAddress,
  findMatchingServiceConstraint,
  findMatchingServiceConstraintForEntity,
  formatTripPlanConfigSummary,
  normalizeTripPlanConfig,
  type ScopedEntityConstraint,
} from '../graph/constraints.util.js';
import {
  type AiToolExecutionContext,
  type FocusedMenuItem,
  type FocusedReviewsSummary,
  haversineKm,
  type ItineraryDay,
  recordMissingData,
  registerGroundedEntity,
  type RetrievalMode,
  sanitizeUntrustedText,
  upsertInspectedEntity,
} from './ai-tools.types.js';
import type { GeocodeCacheService } from './geocode-cache.service.js';

export interface AiToolsDeps {
  mapService: Pick<MapService, 'getDirections'> &
    Partial<Pick<MapService, 'reverseGeocode'>>;
  geocodeCache: Pick<GeocodeCacheService, 'lookup'>;
  tourismService: Pick<
    TourismService,
    'publicCategories' | 'publicPlace' | 'searchPublicForAi'
  >;
  servicesService: Pick<
    ServicesService,
    'getCategories' | 'getServiceById' | 'searchCatalogForPlanning'
  >;
  feedbackService: Pick<FeedbackService, 'publicReviews'> &
    Partial<
      Pick<
        FeedbackService,
        'publicReviewsAnalytics' | 'publicReviewSummariesByServiceIds'
      >
    >;
  hybridRetriever?: Pick<
    HybridRetrieverService,
    'searchTourism' | 'searchServices'
  >;
  accountLocationService?: Pick<AccountLocationService, 'get'>;
  connectionsService?: Pick<ConnectionsService, 'mine'>;
  bookingService?: Pick<BookingService, 'snapshot'>;
  toursService?: Pick<ToursService, 'listMine'> &
    Partial<Pick<ToursService, 'getById'>>;
}

function hydrateSavedTourIntoContext(
  ctx: AiToolExecutionContext,
  detail: TourPlanDetail,
): {
  id: string;
  title: string;
  description: string | null;
  areaName: string | null;
  source: 'AI' | 'MANUAL';
  status: 'ACTIVE' | 'ARCHIVED';
  daysCount: number;
  stopsCount: number;
  isSaved: true;
  days: ItineraryDay[];
} {
  const mappedDays: ItineraryDay[] = [];

  for (const day of detail.days ?? []) {
    const stops: ItineraryDay['stops'] = [];
    for (const stop of day.stops ?? []) {
      const sanitizedName = sanitizeUntrustedText(stop.name, 200) || 'Địa điểm';
      const sanitizedAddress = stop.address
        ? sanitizeUntrustedText(stop.address, 250) || null
        : null;
      const sanitizedCategory = stop.categoryName
        ? sanitizeUntrustedText(stop.categoryName, 120) || null
        : null;
      const sanitizedThumb = sanitizeThumbnailUrl(stop.thumbnailUrl);
      const validCoords =
        Array.isArray(stop.coordinates) &&
        stop.coordinates.length >= 2 &&
        typeof stop.coordinates[0] === 'number' &&
        typeof stop.coordinates[1] === 'number' &&
        Number.isFinite(stop.coordinates[0]) &&
        Number.isFinite(stop.coordinates[1])
          ? ([stop.coordinates[0], stop.coordinates[1]] as [number, number])
          : null;

      registerGroundedEntity(ctx, {
        entityType: stop.entityType,
        id: stop.entityId,
        name: sanitizedName,
        categorySlugOrCode: null,
        categoryName: sanitizedCategory,
        address: sanitizedAddress,
        coordinates: validCoords,
        thumbnailUrl: sanitizedThumb,
        ...(stop.entityType === 'service'
          ? { currentlyOnline: Boolean(stop.currentlyOnline) }
          : {}),
        sourceLabel:
          stop.entityType === 'tourism'
            ? 'Địa điểm du lịch LOCA'
            : 'Dịch vụ LOCA',
      });

      const baseNote = sanitizeUntrustedText(stop.note, 260);
      const note =
        stop.available === false
          ? baseNote
            ? `${baseNote} (Điểm này hiện tạm ẩn hoặc ngừng hoạt động)`
            : 'Điểm này hiện tạm ẩn hoặc ngừng hoạt động trên hệ thống'
          : baseNote;

      stops.push({
        period: stop.period ?? 'any',
        entityType: stop.entityType,
        entityId: stop.entityId,
        name: sanitizedName,
        address: sanitizedAddress,
        categoryName: sanitizedCategory,
        coordinates: validCoords,
        ...(sanitizedThumb ? { thumbnailUrl: sanitizedThumb } : {}),
        ...(stop.entityType === 'service'
          ? { currentlyOnline: Boolean(stop.currentlyOnline) }
          : {}),
        note,
      });
    }

    if (stops.length > 0) {
      mappedDays.push({
        day: day.day,
        title: sanitizeUntrustedText(day.title, 160) || `Ngày ${day.day}`,
        stops,
      });
    }
  }

  const title =
    sanitizeUntrustedText(detail.title, 160) || 'Chuyến tham quan của bạn';
  const description = detail.description
    ? sanitizeUntrustedText(detail.description, 400) || null
    : null;
  const areaName = detail.areaName
    ? sanitizeUntrustedText(detail.areaName, 120) || null
    : null;

  if (mappedDays.length > 0) {
    ctx.proposedItinerary = mappedDays;
    ctx.proposedTourDraft = {
      title,
      description,
      areaName,
      days: mappedDays,
      requiresConfirmation: false,
      savedTourId: detail.id,
    };
  }

  return {
    id: detail.id,
    title,
    description,
    areaName,
    source: detail.source,
    status: detail.status,
    daysCount: mappedDays.length || detail.daysCount,
    stopsCount: mappedDays.reduce((s, d) => s + d.stops.length, 0),
    isSaved: true,
    days: mappedDays,
  };
}

function applyRetrievalMode(
  ctx: AiToolExecutionContext,
  next?: RetrievalMode,
): void {
  if (!next) return;
  if (next === 'postgis_lexical_fallback') {
    ctx.retrievalMode = 'postgis_lexical_fallback';
    return;
  }
  if (
    next === 'hybrid_vector' &&
    ctx.retrievalMode !== 'postgis_lexical_fallback'
  ) {
    ctx.retrievalMode = 'hybrid_vector';
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractTourismCoords(feature: any): [number, number] | null {
  const coords = feature?.geometry?.coordinates;
  if (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  ) {
    return [coords[0], coords[1]];
  }
  return null;
}

function extractServiceCoords(item: any): [number, number] | null {
  if (
    typeof item?.longitude === 'number' &&
    typeof item?.latitude === 'number' &&
    Number.isFinite(item.longitude) &&
    Number.isFinite(item.latitude)
  ) {
    return [item.longitude, item.latitude];
  }
  return null;
}

function formatRadiusLabel(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
}

function effectiveFallbackScopeForTool(
  ctx: AiToolExecutionContext,
): ScopedEntityConstraint | null {
  const cfg = ctx.tripPlanConfig;
  if (!cfg) return null;
  if (cfg.overallAreaScope === 'current_province') {
    return {
      anchor: 'current_province',
      areaName: cfg.currentProvince ?? ctx.currentProvince ?? null,
    };
  }
  if (cfg.overallAreaScope === 'other_province' && cfg.targetArea) {
    return {
      anchor: 'target_area',
      areaName: cfg.targetArea,
    };
  }
  return null;
}

function resolveAiSearchScope(
  ctx: AiToolExecutionContext,
  scoped: ScopedEntityConstraint | null,
  input: {
    lat?: number;
    lng?: number;
    radiusKm?: number;
    province?: string;
  },
): {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  province?: string;
  appliedRadiusKm?: number;
} {
  const effective = scoped ?? effectiveFallbackScopeForTool(ctx);
  const userLoc = ctx.userLocation;
  const currentProv =
    ctx.tripPlanConfig?.currentProvince ?? ctx.currentProvince ?? null;

  let lat = input.lat;
  let lng = input.lng;
  let radiusKm = input.radiusKm;
  let province = input.province?.trim() || undefined;
  let appliedRadiusKm: number | undefined;

  if (!effective) {
    if (
      radiusKm === undefined &&
      userLoc &&
      typeof ctx.radarRadiusKm === 'number' &&
      Number.isFinite(ctx.radarRadiusKm) &&
      ctx.radarRadiusKm > 0 &&
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      haversineKm(lat, lng, userLoc.lat, userLoc.lng) <= 0.2
    ) {
      radiusKm = ctx.radarRadiusKm;
      appliedRadiusKm = ctx.radarRadiusKm;
    }
    return { lat, lng, radiusKm, province, appliedRadiusKm };
  }

  if (effective.anchor === 'user_location' && userLoc) {
    lat = userLoc.lat;
    lng = userLoc.lng;
  } else if (
    effective.anchor === 'current_province' &&
    !province &&
    (effective.areaName || currentProv)
  ) {
    province = (effective.areaName || currentProv) ?? undefined;
  } else if (
    effective.anchor === 'target_area' &&
    !province &&
    (effective.areaName || ctx.tripPlanConfig?.targetArea)
  ) {
    province =
      (effective.areaName || ctx.tripPlanConfig?.targetArea) ?? undefined;
  }

  // Nếu tìm theo khu vực/tỉnh cụ thể (target_area hoặc province khác tỉnh hiện tại),
  // tuyệt đối không để tọa độ userLocation cũ bám theo làm tâm lọc bán kính.
  if (
    userLoc &&
    (effective.anchor === 'target_area' ||
      (province &&
        currentProv &&
        province.toLowerCase() !== currentProv.toLowerCase())) &&
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    haversineKm(lat, lng, userLoc.lat, userLoc.lng) <= 0.2
  ) {
    lat = undefined;
    lng = undefined;
  }

  if (
    typeof effective.maxDistanceKm === 'number' &&
    Number.isFinite(effective.maxDistanceKm)
  ) {
    const requested =
      typeof radiusKm === 'number' && Number.isFinite(radiusKm)
        ? radiusKm
        : effective.maxDistanceKm;
    radiusKm = Math.max(0.1, Math.min(requested, effective.maxDistanceKm));
    appliedRadiusKm = effective.maxDistanceKm;
  } else if (
    effective.anchor === 'user_location' &&
    radiusKm === undefined &&
    typeof ctx.radarRadiusKm === 'number' &&
    Number.isFinite(ctx.radarRadiusKm) &&
    ctx.radarRadiusKm > 0
  ) {
    radiusKm = ctx.radarRadiusKm;
    appliedRadiusKm = ctx.radarRadiusKm;
  }

  return { lat, lng, radiusKm, province, appliedRadiusKm };
}

function isFoodServiceEntity(entity: {
  entityType: 'tourism' | 'service';
  categorySlugOrCode: string | null;
  categoryName: string | null;
  serviceTypeName?: string | null;
}): boolean {
  if (entity.entityType !== 'service') return false;
  if (entity.categorySlugOrCode === 'an-uong') return true;
  const label = `${entity.categoryName ?? ''} ${entity.serviceTypeName ?? ''}`;
  return /ăn uống|ẩm thực|cà phê|cafe|coffee|trà sữa|bánh|quán ăn|nhà hàng|đặc sản|trái cây|nước uống|bún|phở|hủ tiếu/i.test(
    label,
  );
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

function extractTourismThumbnail(properties: any): string | null {
  const media = Array.isArray(properties?.media) ? properties.media : [];
  if (media.length === 0) return null;
  const cover = media.find((m: any) => m?.is_cover && sanitizeThumbnailUrl(m?.url));
  if (cover) return sanitizeThumbnailUrl(cover.url);
  for (const item of media) {
    const safe = sanitizeThumbnailUrl(item?.url);
    if (safe) return safe;
  }
  return null;
}

function extractServiceThumbnail(item: any): string | null {
  return (
    sanitizeThumbnailUrl(item?.avatarUrl) ??
    sanitizeThumbnailUrl(item?.coverImageUrl) ??
    sanitizeThumbnailUrl(item?.backgroundUrl)
  );
}

function extractServiceRouteSummary(details: unknown): {
  hasRoute: boolean;
  movementPattern: string | null;
  stopsCount: number;
  stops: Array<{ order: number; label: string; description: string | null }>;
} {
  if (!details || typeof details !== 'object') {
    return { hasRoute: false, movementPattern: null, stopsCount: 0, stops: [] };
  }
  const d = details as Record<string, any>;
  const r = d.serviceRoute;
  const coords = r?.geometry?.coordinates;
  const hasGeoRoute =
    d.serviceAreaMode === 'route' &&
    r?.geometry?.type === 'LineString' &&
    Array.isArray(coords) &&
    coords.length >= 2;

  const rawStops = Array.isArray(r?.stops)
    ? r.stops
    : Array.isArray(d.stops)
      ? d.stops
      : [];
  const stops: Array<{ order: number; label: string; description: string | null }> = [];
  for (let i = 0; i < rawStops.length && stops.length < 30; i += 1) {
    const st = rawStops[i];
    if (!st || typeof st !== 'object') continue;
    const label = sanitizeUntrustedText(st.label ?? st.name, 120);
    const description = sanitizeUntrustedText(st.description, 160) || null;
    if (!label && !description && typeof st.waypointIndex !== 'number') continue;
    stops.push({
      order: typeof st.waypointIndex === 'number' ? st.waypointIndex + 1 : i + 1,
      label: label || `Trạm ${i + 1}`,
      description,
    });
  }

  return {
    hasRoute: hasGeoRoute || stops.length >= 2,
    movementPattern:
      typeof d.movementPattern === 'string' && d.movementPattern.trim()
        ? d.movementPattern.trim()
        : null,
    stopsCount: stops.length,
    stops,
  };
}

function normalizeMatchTokens(text: string): string {
  return text
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyServiceMatchLevel(
  service: any,
  keyword?: string | null,
  retrievalMode?: string,
): 'exact' | 'semantic' | 'category_only' | undefined {
  const kw = keyword?.trim();
  if (!kw) return undefined;
  const kwNorm = normalizeMatchTokens(kw);
  if (!kwNorm) return undefined;

  const haystack = normalizeMatchTokens(
    [
      service?.name,
      service?.serviceTypeName,
      service?.description,
      typeof service?.connectionDetails === 'object'
        ? JSON.stringify(service.connectionDetails)
        : '',
    ]
      .filter(Boolean)
      .join(' '),
  );

  if (haystack.includes(kwNorm)) return 'exact';

  const tokens = kwNorm.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 0) {
    const matchedCount = tokens.filter((t) => haystack.includes(t)).length;
    if (matchedCount / tokens.length >= 0.6) {
      return 'exact';
    }
  }

  if (retrievalMode === 'hybrid_pgvector' || retrievalMode === 'vector_only') {
    return 'semantic';
  }
  return 'category_only';
}

function formatServiceStatusVi(
  currentlyOnline: boolean,
  operatingStatus?: unknown,
): string {
  const state =
    typeof operatingStatus === 'string'
      ? operatingStatus.trim().toUpperCase()
      : '';
  if (!currentlyOnline || state === 'OFFLINE') {
    return 'Hiện chưa mở trực tuyến';
  }
  if (state === 'PAUSED') return 'Tạm dừng nhận yêu cầu';
  if (state === 'BUSY') return 'Đang bận';
  return 'Đang mở trực tuyến';
}

function formatTourismStatusVi(operationStatus?: unknown): string {
  const state =
    typeof operationStatus === 'string'
      ? operationStatus.trim().toUpperCase()
      : '';
  if (state === 'OPEN') return 'Đang mở cửa';
  if (state === 'TEMPORARILY_CLOSED') return 'Tạm đóng cửa';
  if (state === 'PERMANENTLY_CLOSED') return 'Ngừng hoạt động';
  return 'Chưa rõ giờ mở cửa';
}

function stripViAccentsForMenu(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function extractFullMenu(
  details: any,
  menuKeyword?: string,
): { items: FocusedMenuItem[]; totalCount: number } {
  if (!details || typeof details !== 'object' || !Array.isArray(details.menu)) {
    return { items: [], totalCount: 0 };
  }
  const all: FocusedMenuItem[] = [];
  for (const raw of details.menu) {
    if (!raw || typeof raw !== 'object') continue;
    const name = sanitizeUntrustedText(raw.name, 100);
    if (!name) continue;
    const price =
      typeof raw.price === 'number' && Number.isFinite(raw.price)
        ? raw.price
        : null;
    const unit = sanitizeUntrustedText(raw.unit, 30) || null;
    const description =
      sanitizeUntrustedText(raw.description ?? raw.note, 160) || null;
    all.push({ name, price, unit, description });
  }
  const kw = menuKeyword?.trim();
  if (kw) {
    const needle = stripViAccentsForMenu(kw);
    const filtered = all.filter((m) =>
      stripViAccentsForMenu(`${m.name} ${m.description ?? ''}`).includes(needle),
    );
    if (filtered.length > 0) {
      return { items: filtered.slice(0, 50), totalCount: all.length };
    }
  }
  return { items: all.slice(0, 50), totalCount: all.length };
}

function formatScheduleHours(details: any): string | null {
  if (!details || typeof details !== 'object') return null;
  const direct = sanitizeUntrustedText(details.hours, 120);
  if (direct) return direct;
  const sch = details.schedule;
  if (!sch || typeof sch !== 'object') return null;
  const opensAt = sanitizeUntrustedText(sch.opensAt ?? sch.open ?? sch.from, 20);
  const closesAt = sanitizeUntrustedText(sch.closesAt ?? sch.close ?? sch.to, 20);
  if (!opensAt || !closesAt) return null;
  const days = Array.isArray(sch.days) ? sch.days : [];
  const suffix = days.length >= 7 ? ' (hằng ngày)' : '';
  return `${opensAt} – ${closesAt}${suffix}`;
}

function extractPriceRange(details: any): {
  from: number | null;
  to: number | null;
  unit: string;
} | null {
  if (!details || typeof details !== 'object') return null;
  const from =
    typeof details.priceFrom === 'number' && Number.isFinite(details.priceFrom)
      ? details.priceFrom
      : null;
  const to =
    typeof details.priceTo === 'number' && Number.isFinite(details.priceTo)
      ? details.priceTo
      : null;
  if (from === null && to === null) return null;
  return {
    from,
    to,
    unit: sanitizeUntrustedText(details.priceUnit ?? 'VND', 30) || 'VND',
  };
}

function compactConnectionDetails(details: any): Record<string, unknown> {
  if (!details || typeof details !== 'object') return {};
  const out: Record<string, unknown> = {};
  if (details.schedule) out.schedule = details.schedule;
  if (details.hours) out.hours = sanitizeUntrustedText(details.hours, 120);
  if (typeof details.priceFrom === 'number') out.priceFrom = details.priceFrom;
  if (typeof details.priceTo === 'number') out.priceTo = details.priceTo;
  if (details.priceUnit) {
    out.priceUnit = sanitizeUntrustedText(details.priceUnit, 40);
  }
  if (details.highlights) {
    out.highlights = sanitizeUntrustedText(details.highlights, 300);
  }
  if (Array.isArray(details.diningOptions)) {
    out.diningOptions = details.diningOptions.slice(0, 5);
  }
  if (Array.isArray(details.menu)) {
    out.menuHighlights = details.menu.slice(0, 6).map((m: any) => ({
      name: sanitizeUntrustedText(m?.name, 80),
      price: typeof m?.price === 'number' ? m.price : null,
      unit: sanitizeUntrustedText(m?.unit, 30) || null,
    }));
  }
  if (details.vehicle) {
    out.vehicle = sanitizeUntrustedText(details.vehicle, 120);
  }
  if (details.serviceArea) {
    out.serviceArea = sanitizeUntrustedText(details.serviceArea, 160);
  }
  if (details.notes) {
    out.notes = sanitizeUntrustedText(details.notes, 250);
  }
  return out;
}

async function runToolWithProgress(
  ctx: AiToolExecutionContext,
  toolName: string,
  startLabel: string,
  endLabel: string,
  fn: () => Promise<unknown>,
): Promise<string> {
  ctx.onProgress?.({ stage: 'tool_start', tool: toolName, label: startLabel });
  try {
    const result = await fn();
    return JSON.stringify(result);
  } catch (err: any) {
    const message = sanitizeUntrustedText(
      err?.message || 'Không thể truy vấn công cụ lúc này.',
      200,
    );
    return JSON.stringify({ error: message });
  } finally {
    ctx.onProgress?.({ stage: 'tool_end', tool: toolName, label: endLabel });
  }
}

export function buildAuthorizedTools(
  deps: AiToolsDeps,
  ctx: AiToolExecutionContext,
): StructuredToolInterface[] {
  const configureTripConstraints = tool(
    async (rawConfig) =>
      runToolWithProgress(
        ctx,
        'configure_trip_constraints',
        'Đang phân tích yêu cầu và thiết lập bộ lọc tìm kiếm...',
        'Đã thiết lập cấu hình tìm kiếm theo yêu cầu.',
        async () => {
          const anyNeedsCurrentProvince =
            rawConfig.overallAreaScope === 'current_province' ||
            rawConfig.tourism?.anchor === 'current_province' ||
            Boolean(
              rawConfig.services?.some((s) => s.anchor === 'current_province'),
            );

          let resolvedProvince = ctx.currentProvince ?? null;
          if (
            anyNeedsCurrentProvince &&
            !resolvedProvince &&
            ctx.userLocation &&
            typeof deps.mapService?.reverseGeocode === 'function'
          ) {
            try {
              const rev = await deps.mapService.reverseGeocode(
                ctx.userLocation.lat,
                ctx.userLocation.lng,
              );
              resolvedProvince = extractProvinceFromAddress(
                rev?.address ?? null,
                rev?.compound ?? null,
              );
              if (resolvedProvince) {
                ctx.currentProvince = resolvedProvince;
              }
            } catch {
              // Best-effort reverse geocode; keep running even on upstream errors.
            }
          }

          const normalized = normalizeTripPlanConfig(rawConfig, resolvedProvince);
          // Nếu người dùng đã chỉ định targetArea cụ thể khác với tỉnh hiện tại,
          // không cho phép anchor bị gắn nhầm 'current_province' làm sai phạm vi hiển thị.
          const explicitTarget = normalized.targetArea?.trim();
          const hasDistinctTarget =
            Boolean(explicitTarget) &&
            (!resolvedProvince ||
              !explicitTarget!.toLowerCase().includes(resolvedProvince.toLowerCase()));
          if (hasDistinctTarget && explicitTarget) {
            if (normalized.overallAreaScope === 'current_province') {
              normalized.overallAreaScope = 'other_province';
            }
            if (
              normalized.tourism &&
              normalized.tourism.anchor === 'current_province'
            ) {
              normalized.tourism = {
                ...normalized.tourism,
                anchor: 'target_area',
                areaName: explicitTarget,
              };
            }
            normalized.services = normalized.services.map((svc) =>
              svc.anchor === 'current_province'
                ? { ...svc, anchor: 'target_area', areaName: explicitTarget }
                : svc,
            );
          }
          ctx.tripPlanConfig = normalized;

          const needsUserLocation =
            normalized.tourism?.anchor === 'user_location' ||
            normalized.services.some((s) => s.anchor === 'user_location');

          return {
            configured: true,
            config: normalized,
            summaryLabels: formatTripPlanConfigSummary(normalized),
            resolvedCurrentProvince: normalized.currentProvince,
            userLocationAvailable: Boolean(ctx.userLocation),
            userLocation: ctx.userLocation ?? null,
            ...(needsUserLocation && !ctx.userLocation
              ? {
                  missingUserLocationWarning:
                    'Người dùng yêu cầu tìm quanh vị trí hiện tại nhưng chưa cung cấp tọa độ GPS. Hãy nhắc nhẹ người dùng bật định vị để lọc chính xác quanh họ.',
                }
              : {}),
          };
        },
      ),
    {
      name: 'configure_trip_constraints',
      description:
        'Chuyển đổi yêu cầu tự nhiên của người dùng thành cấu hình ràng buộc tìm kiếm & lập lịch trình có cấu trúc (hỗ trợ tách riêng phạm vi cho tham quan và từng nhóm dịch vụ như ăn uống 500m quanh bạn nhưng tham quan quanh cả tỉnh). Luôn gọi trước khi tìm kiếm khi câu hỏi có ràng buộc khoảng cách, khu vực, số ngày, thứ tự hoạt động hoặc sở thích.',
      schema: z.object({
        daysCount: z.number().int().min(1).max(14).optional(),
        overallAreaScope: z
          .enum(['around_me', 'current_province', 'other_province', 'mixed', 'any'])
          .optional(),
        targetArea: z
          .string()
          .max(120)
          .optional()
          .describe('Tên tỉnh/thành phố hoặc huyện đích (nếu có), ví dụ: Cần Thơ, Tri Tôn'),
        sequencePreference: z
          .enum(['play_then_eat', 'eat_then_play', 'balanced'])
          .optional(),
        preferences: z
          .array(z.string().max(80))
          .max(8)
          .optional()
          .describe('Các sở thích hoặc yêu cầu thêm của người dùng'),
        tourism: z
          .object({
            anchor: z.enum([
              'user_location',
              'current_province',
              'target_area',
              'any',
            ]),
            areaName: z.string().max(120).optional(),
            maxDistanceKm: z.number().min(0.1).max(100).optional(),
            categorySlugOrCode: z.string().max(60).optional(),
            minCount: z.number().int().min(1).max(20).optional(),
          })
          .optional(),
        services: z
          .array(
            z.object({
              anchor: z.enum([
                'user_location',
                'current_province',
                'target_area',
                'any',
              ]),
              areaName: z.string().max(120).optional(),
              maxDistanceKm: z.number().min(0.1).max(100).optional(),
              categorySlugOrCode: z
                .string()
                .max(60)
                .optional()
                .describe('Slug nhóm dịch vụ: an-uong, di-chuyen, van-tai, sua-chua-cuu-ho hoặc all'),
              minCount: z.number().int().min(1).max(20).optional(),
              mode: z.enum(['planning', 'realtime']).optional(),
            }),
          )
          .max(8)
          .optional(),
      }),
    },
  );

  const listCatalogTaxonomies = tool(
    async () =>
      runToolWithProgress(
        ctx,
        'list_catalog_taxonomies',
        'Đang kiểm tra danh mục du lịch và dịch vụ của LOCA...',
        'Đã kiểm tra danh mục hệ thống.',
        async () => {
          const [tourismCats, serviceCats] = await Promise.all([
            deps.tourismService.publicCategories(),
            deps.servicesService.getCategories(),
          ]);
          return {
            tourismCategories: (Array.isArray(tourismCats) ? tourismCats : [])
              .filter((c: any) => c.is_active !== false)
              .map((c: any) => ({
                code: c.code,
                name: c.name,
                description: sanitizeUntrustedText(c.description, 160),
              })),
            serviceCategories: (Array.isArray(serviceCats) ? serviceCats : [])
              .filter((c: any) => c.isActive !== false)
              .map((c: any) => ({
                slug: c.slug,
                name: c.name,
                description: sanitizeUntrustedText(c.description, 160),
                types: Array.isArray(c.types)
                  ? c.types
                      .filter((t: any) => t.isActive !== false)
                      .map((t: any) => ({ slug: t.slug, name: t.name }))
                  : [],
              })),
          };
        },
      ),
    {
      name: 'list_catalog_taxonomies',
      description:
        'Lấy danh sách các phân loại du lịch và danh mục dịch vụ hiện có trong LOCA (ví dụ an-uong, di-chuyen, van-tai, sua-chua-cuu-ho). Luôn gọi trước khi tìm danh mục lạ như lưu trú để biết hệ thống có hỗ trợ hay chưa.',
      schema: z.object({}),
    },
  );

  const geocodeArea = tool(
    async ({ area }) =>
      runToolWithProgress(
        ctx,
        'geocode_area',
        `Đang xác định tọa độ khu vực ${sanitizeUntrustedText(area, 60)}...`,
        'Đã xác định tọa độ khu vực.',
        async () => deps.geocodeCache.lookup(area),
      ),
    {
      name: 'geocode_area',
      description:
        'Chuyển đổi tên địa danh, huyện, tỉnh (ví dụ "Tri Tôn, An Giang") thành tọa độ lat/lng chuẩn.',
      schema: z.object({
        area: z.string().min(2).max(200).describe('Tên địa danh hoặc khu vực'),
      }),
    },
  );

  const searchTourismPlaces = tool(
    async (input) =>
      runToolWithProgress(
        ctx,
        'search_tourism_places',
        'Đang tìm địa điểm du lịch công khai trên LOCA...',
        'Đã tra cứu địa điểm du lịch.',
        async () => {
          const resolvedScope = resolveAiSearchScope(
            ctx,
            ctx.tripPlanConfig?.tourism ?? null,
            input,
          );
          const searchParams = {
            lat: resolvedScope.lat,
            lng: resolvedScope.lng,
            radiusKm: resolvedScope.radiusKm,
            categoryCode: input.categoryCode,
            keyword: input.keyword,
            province: resolvedScope.province,
            limit: input.limit,
          };
          const result = deps.hybridRetriever
            ? await deps.hybridRetriever.searchTourism(searchParams)
            : await deps.tourismService.searchPublicForAi(searchParams);
          applyRetrievalMode(ctx, result?.retrievalMode);
          const excludeIdSet = new Set(
            (input.excludeIds ?? []).map((id) => id.trim()).filter(Boolean),
          );
          const features = (
            Array.isArray(result?.features) ? result.features : []
          ).filter((f: any) => !excludeIdSet.has(f?.id));
          if (features.length === 0) {
            const scopeDetails: string[] = [];
            if (resolvedScope.appliedRadiusKm !== undefined) {
              scopeDetails.push(
                `trong phạm vi ${formatRadiusLabel(resolvedScope.appliedRadiusKm)}`,
              );
            }
            if (resolvedScope.province) {
              scopeDetails.push(`tại ${resolvedScope.province}`);
            }
            recordMissingData(ctx, {
              category: input.categoryCode || 'tourism',
              area: resolvedScope.province || input.keyword || undefined,
              reasonCode: 'NO_DATA_IN_AREA',
              reason: scopeDetails.length
                ? `Chưa tìm thấy địa điểm du lịch công khai phù hợp ${scopeDetails.join(' ')} trong cơ sở dữ liệu LOCA.`
                : 'Chưa tìm thấy địa điểm du lịch công khai phù hợp điều kiện trong cơ sở dữ liệu LOCA.',
            });
          }

          const items = features.map((f: any) => {
            const p = f.properties ?? {};
            const coords = extractTourismCoords(f);
            const firstCat = Array.isArray(p.categories) ? p.categories[0] : null;
            const thumbnailUrl = extractTourismThumbnail(p);
            const distanceKm =
              typeof f.distanceKm === 'number' && Number.isFinite(f.distanceKm)
                ? f.distanceKm
                : null;
            registerGroundedEntity(ctx, {
              entityType: 'tourism',
              id: f.id,
              name: sanitizeUntrustedText(p.name, 200),
              categorySlugOrCode: firstCat?.code ?? null,
              categoryName: firstCat?.name ?? null,
              address: sanitizeUntrustedText(p.address, 250) || null,
              coordinates: coords,
              thumbnailUrl,
              distanceKm,
              sourceLabel: 'Địa điểm du lịch LOCA',
            });
            return {
              id: f.id,
              name: sanitizeUntrustedText(p.name, 200),
              summary: sanitizeUntrustedText(p.summary, 300),
              address: sanitizeUntrustedText(p.address, 250),
              categories: Array.isArray(p.categories)
                ? p.categories.map((c: any) => ({ name: c.name }))
                : [],
              coordinates: coords,
              distanceKm,
              trangThaiHoatDong: formatTourismStatusVi(p.operation_status),
              hasOpeningHours:
                Array.isArray(p.opening_hours) && p.opening_hours.length > 0,
              admission: p.admission ?? null,
              hasThumbnail: Boolean(thumbnailUrl),
            };
          });

          return {
            items,
            count: items.length,
            retrievalMode: result?.retrievalMode ?? ctx.retrievalMode,
            untrustedUserContent: true,
          };
        },
      ),
    {
      name: 'search_tourism_places',
      description:
        'Tìm kiếm các địa điểm du lịch công khai (PUBLISHED) theo bán kính tọa độ, mã danh mục du lịch hoặc từ khóa.',
      schema: z.object({
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
        radiusKm: z.number().min(0.1).max(100).optional(),
        categoryCode: z
          .string()
          .max(60)
          .optional()
          .describe('Ví dụ: khu-du-lich, khu-sinh-thai, di-tich-lich-su, khu-vuc-van-hoa'),
        keyword: z.string().max(120).optional(),
        province: z
          .string()
          .max(100)
          .optional()
          .describe('Lọc cứng theo tên tỉnh/thành phố hoặc khu vực hành chính, ví dụ: Cần Thơ, An Giang'),
        excludeIds: z
          .array(z.string().uuid())
          .max(20)
          .optional()
          .describe('Loại bỏ cứng các địa điểm người dùng đã từ chối hoặc yêu cầu bỏ qua'),
        limit: z.number().int().min(1).max(30).optional(),
      }),
    },
  );

  const getTourismPlaceDetail = tool(
    async ({ placeId }) =>
      runToolWithProgress(
        ctx,
        'get_tourism_place_detail',
        'Đang đọc chi tiết địa điểm du lịch...',
        'Đã đọc chi tiết địa điểm du lịch.',
        async () => {
          if (!UUID_REGEX.test(placeId)) {
            return { found: false, error: 'placeId không hợp lệ' };
          }
          const f = await deps.tourismService.publicPlace(placeId);
          const p = (f as any)?.properties ?? {};
          const coords = extractTourismCoords(f);
          const firstCat = Array.isArray(p.categories) ? p.categories[0] : null;
          const thumbnailUrl = extractTourismThumbnail(p);
          registerGroundedEntity(ctx, {
            entityType: 'tourism',
            id: (f as any).id,
            name: sanitizeUntrustedText(p.name, 200),
            categorySlugOrCode: firstCat?.code ?? null,
            categoryName: firstCat?.name ?? null,
            address: sanitizeUntrustedText(p.address, 250) || null,
            coordinates: coords,
            thumbnailUrl,
            sourceLabel: 'Địa điểm du lịch LOCA',
          });
          return {
            found: true,
            id: (f as any).id,
            name: sanitizeUntrustedText(p.name, 200),
            address: sanitizeUntrustedText(p.address, 250),
            administrativeArea: p.administrative_area ?? null,
            summary: sanitizeUntrustedText(p.summary, 350),
            description: sanitizeUntrustedText(p.description, 800),
            visitNotes: sanitizeUntrustedText(p.visit_notes, 400),
            openingHours: p.opening_hours ?? [],
            admission: p.admission ?? null,
            trangThaiHoatDong: formatTourismStatusVi(p.operation_status),
            coordinates: coords,
            categories: Array.isArray(p.categories)
              ? p.categories.map((c: any) => ({ name: c.name }))
              : [],
            hasThumbnail: Boolean(thumbnailUrl),
            untrustedUserContent: true,
          };
        },
      ),
    {
      name: 'get_tourism_place_detail',
      description:
        'Lấy thông tin chi tiết một địa điểm du lịch công khai (giờ mở cửa, giá vé, lưu ý tham quan, mô tả).',
      schema: z.object({
        placeId: z.string().uuid().describe('UUID địa điểm du lịch'),
      }),
    },
  );

  const searchServicesCatalog = tool(
    async (input) =>
      runToolWithProgress(
        ctx,
        'search_services_catalog',
        'Đang tìm kiếm dịch vụ phù hợp trên LOCA...',
        'Đã tra cứu danh mục dịch vụ.',
        async () => {
          const requestedSlug = input.categorySlug?.trim();
          const mode: 'planning' | 'realtime' =
            input.mode === 'realtime' ? 'realtime' : 'planning';

          if (requestedSlug && requestedSlug !== 'all') {
            const categories = await deps.servicesService.getCategories();
            const activeSlugs = new Set<string>();
            const available: Array<{ slug: string; name: string }> = [];
            for (const c of Array.isArray(categories) ? categories : []) {
              if (c.isActive === false) continue;
              if (c.slug) {
                activeSlugs.add(c.slug);
                available.push({ slug: c.slug, name: c.name });
              }
              for (const t of Array.isArray(c.types) ? c.types : []) {
                if (t.isActive !== false && t.slug) activeSlugs.add(t.slug);
              }
            }
            if (!activeSlugs.has(requestedSlug)) {
              const reason = `Hệ thống LOCA hiện chưa hỗ trợ danh mục dịch vụ '${requestedSlug}' trong cơ sở dữ liệu công khai.`;
              recordMissingData(ctx, {
                category: requestedSlug,
                area: input.keyword || undefined,
                reasonCode: 'NO_MATCHING_CATEGORY',
                reason,
              });
              return {
                items: [],
                count: 0,
                mode,
                missingCategory: requestedSlug,
                availableCategories: available,
                note: reason,
              };
            }
          }

          const matchedSvcConstraint = findMatchingServiceConstraint(
            ctx.tripPlanConfig,
            requestedSlug,
          );
          const effectiveMode: 'planning' | 'realtime' =
            matchedSvcConstraint?.mode === 'realtime' ? 'realtime' : mode;
          const resolvedScope = resolveAiSearchScope(
            ctx,
            matchedSvcConstraint,
            input,
          );
          const effectiveLimit = Math.min(
            input.keyword ? 12 : 10,
            Math.max(1, input.limit ?? 8),
          );
          const serviceSearchParams = {
            lat: resolvedScope.lat,
            lng: resolvedScope.lng,
            radiusKm: resolvedScope.radiusKm,
            categorySlug: requestedSlug,
            keyword: input.keyword,
            province: resolvedScope.province,
            maxPrice: input.maxPrice,
            mode: effectiveMode,
            limit: effectiveLimit,
          };
          let res = deps.hybridRetriever
            ? await deps.hybridRetriever.searchServices(serviceSearchParams)
            : await deps.servicesService.searchCatalogForPlanning(
                serviceSearchParams,
              );
          applyRetrievalMode(ctx, res?.retrievalMode);
          const excludeIdSet = new Set(
            (input.excludeIds ?? []).map((id) => id.trim()).filter(Boolean),
          );
          const filterHardExclusions = (list: any[]): any[] =>
            list.filter((s: any) => {
              if (excludeIdSet.has(s?.id)) return false;
              if (
                input.excludeOwned &&
                ctx.actor.isAuthenticated &&
                ctx.actor.userId &&
                (s?.ownerId === ctx.actor.userId || s?.owner?.id === ctx.actor.userId)
              ) {
                return false;
              }
              return true;
            });

          let rawItems = filterHardExclusions(
            Array.isArray(res?.items) ? res.items : [],
          );
          let offlineFallback = false;

          if (rawItems.length === 0 && effectiveMode === 'realtime') {
            const planningParams = {
              ...serviceSearchParams,
              mode: 'planning' as const,
            };
            const planningRes = deps.hybridRetriever
              ? await deps.hybridRetriever.searchServices(planningParams)
              : await deps.servicesService.searchCatalogForPlanning(
                  planningParams,
                );
            const planningItems = filterHardExclusions(
              Array.isArray(planningRes?.items) ? planningRes.items : [],
            );
            if (planningItems.length > 0) {
              res = planningRes;
              rawItems = planningItems;
              offlineFallback = true;
            }
          }

          if (rawItems.length === 0) {
            const scopeDetails: string[] = [];
            if (resolvedScope.appliedRadiusKm !== undefined) {
              scopeDetails.push(
                `trong phạm vi ${formatRadiusLabel(resolvedScope.appliedRadiusKm)}`,
              );
            }
            if (resolvedScope.province) {
              scopeDetails.push(`tại ${resolvedScope.province}`);
            }
            recordMissingData(ctx, {
              category: requestedSlug || undefined,
              area: resolvedScope.province || input.keyword || undefined,
              reasonCode:
                effectiveMode === 'realtime'
                  ? 'NO_ONLINE_SERVICE_NOW'
                  : 'NO_DATA_IN_AREA',
              reason:
                effectiveMode === 'realtime'
                  ? scopeDetails.length
                    ? `Hiện không có dịch vụ phù hợp đang trực tuyến ${scopeDetails.join(' ')}.`
                    : 'Hiện không có dịch vụ phù hợp đang trực tuyến trong khu vực tìm kiếm.'
                  : scopeDetails.length
                    ? `Chưa có dịch vụ đã duyệt phù hợp ${scopeDetails.join(' ')} của LOCA.`
                    : 'Chưa có dịch vụ đã duyệt phù hợp trong khu vực tìm kiếm của LOCA.',
            });
          }

          let ratingMap: Record<
            string,
            { count: number; average: number; verifiedCount: number; verifiedAverage: number }
          > = {};
          if (
            rawItems.length > 0 &&
            typeof deps.feedbackService.publicReviewSummariesByServiceIds === 'function'
          ) {
            try {
              ratingMap = await deps.feedbackService.publicReviewSummariesByServiceIds(
                rawItems.map((s: any) => s.id),
              );
            } catch {
              ratingMap = {};
            }
          }

          const items = rawItems.map((s: any) => {
            const coords = extractServiceCoords(s);
            const thumbnailUrl = extractServiceThumbnail(s);
            const distanceKm =
              typeof s.distanceKm === 'number' && Number.isFinite(s.distanceKm)
                ? s.distanceKm
                : null;
            const currentlyOnline = Boolean(s.currentlyOnline);
            const isOwnedByCurrentUser = Boolean(
              ctx.actor.isAuthenticated &&
                ctx.actor.userId &&
                (s.ownerId === ctx.actor.userId || s.owner?.id === ctx.actor.userId),
            );
            const matchLevel = classifyServiceMatchLevel(
              s,
              input.keyword,
              res?.retrievalMode ?? ctx.retrievalMode,
            );
            const routeInfo = extractServiceRouteSummary(s.connectionDetails);
            const hasRoute = routeInfo.hasRoute;
            const ratingInfo = ratingMap[s.id];
            const ratingAverage =
              ratingInfo && ratingInfo.count > 0 ? ratingInfo.average : null;
            const reviewCount = ratingInfo ? ratingInfo.count : null;
            registerGroundedEntity(ctx, {
              entityType: 'service',
              id: s.id,
              name: sanitizeUntrustedText(s.name, 200),
              categorySlugOrCode: s.categorySlug ?? null,
              categoryName: s.categoryName ?? null,
              serviceTypeName: s.serviceTypeName ?? null,
              address: sanitizeUntrustedText(s.address, 250) || null,
              coordinates: coords,
              thumbnailUrl,
              distanceKm,
              currentlyOnline,
              ...(isOwnedByCurrentUser ? { isOwnedByCurrentUser: true } : {}),
              ...(hasRoute ? { hasRoute: true } : {}),
              ratingAverage,
              reviewCount,
              sourceLabel: 'Dịch vụ LOCA',
            });
            const priceRange = extractPriceRange(s.connectionDetails);
            return {
              id: s.id,
              name: sanitizeUntrustedText(s.name, 140),
              description: sanitizeUntrustedText(s.description, 140),
              address: sanitizeUntrustedText(s.address, 140),
              locationType: s.locationType === 'mobile' ? 'lưu động' : 'cố định',
              coordinates: coords,
              distanceKm,
              categoryName: s.categoryName,
              serviceTypeName: s.serviceTypeName,
              currentlyOnline,
              ...(isOwnedByCurrentUser ? { isOwnedByCurrentUser: true } : {}),
              ...(hasRoute
                ? {
                    hasRoute: true,
                    ...(routeInfo.stops.length > 0
                      ? {
                          routeStops: routeInfo.stops
                            .slice(0, 12)
                            .map((st) => st.label),
                        }
                      : {}),
                  }
                : {}),
              ...(matchLevel ? { matchLevel } : {}),
              trangThaiHoatDong: formatServiceStatusVi(
                currentlyOnline,
                s.operatingStatus,
              ),
              ...(ratingInfo && ratingInfo.count > 0
                ? {
                    ratingAverage: ratingInfo.average,
                    reviewCount: ratingInfo.count,
                    verifiedReviewCount: ratingInfo.verifiedCount,
                  }
                : {}),
              ...(priceRange ? { priceRange } : {}),
              hasThumbnail: Boolean(thumbnailUrl),
            };
          });

          const totalMatched =
            typeof (res as any)?.totalCount === 'number' &&
            (res as any).totalCount >= items.length
              ? (res as any).totalCount
              : items.length;
          const truncated = totalMatched > items.length;

          return {
            items,
            count: items.length,
            totalMatched,
            truncated,
            mode: offlineFallback ? 'planning' : effectiveMode,
            ...(offlineFallback
              ? {
                  offlineFallback: true,
                  note: `Hiện chưa có dịch vụ đang mở trực tuyến, nhưng LOCA có ${items.length} dịch vụ đã duyệt phù hợp trong khu vực (hiện chưa mở trực tuyến). Hãy giới thiệu các dịch vụ này và ghi rõ là hiện chưa mở trực tuyến.`,
                }
              : {}),
            retrievalMode: res?.retrievalMode ?? ctx.retrievalMode,
            untrustedUserContent: true,
          };
        },
      ),
    {
      name: 'search_services_catalog',
      description:
        'Tìm kiếm dịch vụ đã duyệt trên LOCA. Dùng mode="planning" khi lập lịch trình chuyến đi sắp tới (bao gồm quán đang nghỉ ngoài giờ, kèm cờ currentlyOnline) và mode="realtime" khi khách cần gọi/sử dụng ngay lúc này.',
      schema: z.object({
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
        radiusKm: z.number().min(0.1).max(100).optional(),
        categorySlug: z
          .string()
          .max(80)
          .optional()
          .describe('Slug danh mục hoặc loại hình, ví dụ an-uong, di-chuyen, van-tai'),
        keyword: z.string().max(120).optional(),
        province: z
          .string()
          .max(100)
          .optional()
          .describe('Lọc cứng theo tên tỉnh/thành phố hoặc khu vực hành chính, ví dụ: Cần Thơ, An Giang'),
        maxPrice: z.number().nonnegative().optional(),
        mode: z.enum(['planning', 'realtime']).optional(),
        excludeOwned: z
          .boolean()
          .optional()
          .describe('Đặt true khi chủ dịch vụ yêu cầu tìm các quán/dịch vụ KHÁC không phải của chính họ'),
        excludeIds: z
          .array(z.string().uuid())
          .max(20)
          .optional()
          .describe('Loại bỏ cứng các dịch vụ người dùng đã từ chối hoặc yêu cầu bỏ qua'),
        limit: z.number().int().min(1).max(30).optional(),
      }),
    },
  );

  const getServiceDetail = tool(
    async ({ serviceId, menuKeyword }) =>
      runToolWithProgress(
        ctx,
        'get_service_detail',
        'Đang đọc hồ sơ chi tiết dịch vụ...',
        'Đã đọc hồ sơ dịch vụ.',
        async () => {
          if (!UUID_REGEX.test(serviceId)) {
            return { found: false, error: 'serviceId không hợp lệ' };
          }
          // Call purely as public viewer (no userId/role) to prevent leaking pending revisions/private fields.
          const s = await deps.servicesService.getServiceById(serviceId);
          const isSuspended =
            s?.suspendedUntil &&
            new Date(s.suspendedUntil).getTime() > Date.now();
          if (!s || s.approvalStatus !== 'APPROVED' || isSuspended) {
            return {
              found: false,
              error: 'Dịch vụ không tồn tại hoặc hiện không được công khai.',
            };
          }
          const coords = extractServiceCoords(s);
          const thumbnailUrl = extractServiceThumbnail(s);
          const currentlyOnline = Boolean(s.online);
          const routeInfo = extractServiceRouteSummary(s.connectionDetails);
          const hasRoute = routeInfo.hasRoute;
          const fullMenu = extractFullMenu(s.connectionDetails, menuKeyword);
          const compactDetails = compactConnectionDetails(s.connectionDetails);
          const hours = formatScheduleHours(s.connectionDetails);
          const highlights =
            typeof compactDetails.highlights === 'string'
              ? compactDetails.highlights
              : null;
          const notes =
            typeof compactDetails.notes === 'string' ? compactDetails.notes : null;
          const priceRange = extractPriceRange(s.connectionDetails);

          registerGroundedEntity(ctx, {
            entityType: 'service',
            id: s.id,
            name: sanitizeUntrustedText(s.name, 200),
            categorySlugOrCode: s.categorySlug ?? null,
            categoryName: s.categoryName ?? null,
            serviceTypeName: s.serviceTypeName ?? null,
            address: sanitizeUntrustedText(s.address, 250) || null,
            coordinates: coords,
            thumbnailUrl,
            currentlyOnline,
            ...(hasRoute ? { hasRoute: true } : {}),
            sourceLabel: 'Dịch vụ LOCA',
          });

          upsertInspectedEntity(ctx, {
            entityType: 'service',
            id: s.id,
            name: sanitizeUntrustedText(s.name, 200),
            categoryName: s.categoryName ?? null,
            serviceTypeName: s.serviceTypeName ?? null,
            address: sanitizeUntrustedText(s.address, 250) || null,
            coordinates: coords,
            thumbnailUrl,
            currentlyOnline,
            hours,
            priceRange,
            highlights,
            notes,
            ...(fullMenu.items.length > 0
              ? { menu: fullMenu.items, totalMenuCount: fullMenu.totalCount }
              : {}),
          });

          return {
            found: true,
            id: s.id,
            name: sanitizeUntrustedText(s.name, 200),
            description: sanitizeUntrustedText(s.description, 1000),
            address: sanitizeUntrustedText(s.address, 250),
            phone: sanitizeUntrustedText(s.phone, 30) || null,
            website: sanitizeUntrustedText(s.website, 200) || null,
            locationType: s.locationType === 'mobile' ? 'lưu động' : 'cố định',
            coordinates: coords,
            currentlyOnline,
            ...(hasRoute
              ? {
                  hasRoute: true,
                  routeStopsCount: routeInfo.stopsCount,
                  routeStops: routeInfo.stops,
                }
              : {}),
            trangThaiHoatDong: formatServiceStatusVi(
              currentlyOnline,
              s.operatingStatus,
            ),
            categoryName: s.categoryName,
            serviceTypeName: s.serviceTypeName,
            details: {
              ...compactDetails,
              ...(fullMenu.items.length > 0
                ? {
                    menu: fullMenu.items,
                    totalMenuCount: fullMenu.totalCount,
                  }
                : {}),
            },
            hasThumbnail: Boolean(thumbnailUrl),
            untrustedUserContent: true,
          };
        },
      ),
    {
      name: 'get_service_detail',
      description:
        'Đọc đầy đủ thông tin công khai của một dịch vụ cụ thể (toàn bộ thực đơn/sản phẩm kèm giá, giờ phục vụ, khoảng giá, mô tả, ghi chú, trạng thái trực tuyến). Gọi công cụ này khi người dùng hỏi đích danh một cửa hàng/dịch vụ hoặc hỏi cửa hàng đó bán những món gì.',
      schema: z.object({
        serviceId: z.string().uuid().describe('UUID dịch vụ'),
        menuKeyword: z
          .string()
          .max(80)
          .optional()
          .describe('Từ khóa lọc nhanh trong thực đơn nếu người dùng chỉ hỏi một nhóm món cụ thể'),
      }),
    },
  );

  const getServiceReviewsSummary = tool(
    async ({ serviceId, limit }) =>
      runToolWithProgress(
        ctx,
        'get_service_reviews_summary',
        'Đang phân tích đánh giá công khai đa chiều...',
        'Đã tổng hợp thống kê và mẫu đánh giá công khai.',
        async () => {
          if (!UUID_REGEX.test(serviceId)) {
            return { found: false, error: 'serviceId không hợp lệ' };
          }
          if (typeof deps.feedbackService.publicReviewsAnalytics === 'function') {
            const analytics =
              await deps.feedbackService.publicReviewsAnalytics(serviceId);
            const samples = analytics.samples.map((r) => ({
              id: r.id,
              rating: r.rating,
              comment: sanitizeUntrustedText(r.comment, 200) || null,
              verified: r.verified,
              reviewerName: sanitizeUntrustedText(r.reviewerName, 80) || null,
              sentiment: r.sentiment,
              createdAt: r.createdAt,
            }));
            const reviewsSummary: FocusedReviewsSummary = {
              count: analytics.summary.count,
              average: analytics.summary.average,
              verifiedCount: analytics.summary.verifiedCount,
              verifiedAverage: analytics.summary.verifiedAverage,
              unverifiedCount: analytics.summary.unverifiedCount,
              unverifiedAverage: analytics.summary.unverifiedAverage,
              distribution: analytics.summary.distribution,
              discrepancyWarning: analytics.summary.discrepancyWarning,
              samples,
            };

            const existing = ctx.evidenceRegistry.get(`service:${serviceId}`);
            if (existing) {
              registerGroundedEntity(ctx, {
                ...existing,
                ratingAverage: reviewsSummary.average,
                reviewCount: reviewsSummary.count,
              });
            }
            upsertInspectedEntity(ctx, {
              entityType: 'service',
              id: serviceId,
              reviews: reviewsSummary,
            });

            return {
              serviceId,
              summary: analytics.summary,
              snippets: samples.map((r) => ({
                rating: r.rating,
                comment: r.comment,
                verified: r.verified,
                sentiment: r.sentiment,
                createdAt: r.createdAt,
              })),
              untrustedUserContent: true,
            };
          }

          const cappedLimit = Math.max(1, Math.min(12, limit ?? 10));
          const res = await deps.feedbackService.publicReviews(serviceId, {
            page: 1,
            limit: cappedLimit,
          });
          const samples = (Array.isArray(res?.reviews) ? res.reviews : [])
            .slice(0, cappedLimit)
            .map((r: any, idx: number) => {
              const rating = Number(r.rating ?? 0);
              return {
                id: String(r.id ?? `rev-${idx}`),
                rating,
                comment: sanitizeUntrustedText(r.comment, 200) || null,
                verified: Boolean(r.verified),
                reviewerName: sanitizeUntrustedText(r.reviewerName, 80) || null,
                sentiment: (rating >= 4
                  ? 'positive'
                  : rating === 3
                    ? 'neutral'
                    : 'critical') as 'positive' | 'neutral' | 'critical',
                createdAt: r.createdAt ? String(r.createdAt) : '',
              };
            });
          const count = Number(res?.summary?.count ?? 0);
          const average = Number(res?.summary?.average ?? 0);
          const verifiedSamples = samples.filter((s) => s.verified);
          const unverifiedSamples = samples.filter((s) => !s.verified);
          const avgOf = (list: typeof samples) =>
            list.length
              ? Math.round(
                  (list.reduce((sum, x) => sum + x.rating, 0) / list.length) *
                    10,
                ) / 10
              : 0;
          const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
          for (const s of samples) {
            if (s.rating >= 1 && s.rating <= 5) {
              dist[s.rating as 1 | 2 | 3 | 4 | 5] += 1;
            }
          }
          upsertInspectedEntity(ctx, {
            entityType: 'service',
            id: serviceId,
            reviews: {
              count,
              average,
              verifiedCount: verifiedSamples.length,
              verifiedAverage: avgOf(verifiedSamples),
              unverifiedCount: unverifiedSamples.length,
              unverifiedAverage: avgOf(unverifiedSamples),
              distribution: dist,
              discrepancyWarning: null,
              samples,
            },
          });

          return {
            serviceId,
            summary: { count, average },
            snippets: samples.map((r) => ({
              rating: r.rating,
              comment: r.comment,
              verified: r.verified,
              createdAt: r.createdAt || null,
            })),
            untrustedUserContent: true,
          };
        },
      ),
    {
      name: 'get_service_reviews_summary',
      description:
        'Phân tích toàn bộ đánh giá công khai của một dịch vụ: điểm trung bình, phân bố 5 sao đến 1 sao, tách bạch đánh giá đã xác thực từ kết nối thực tế với đánh giá trực tiếp, cảnh báo chênh lệch bất thường và tối đa 12 nhận xét mẫu phân tầng (tích cực, trung tính, góp ý).',
      schema: z.object({
        serviceId: z.string().uuid(),
        limit: z.number().int().min(1).max(12).optional(),
      }),
    },
  );

  const estimateRoute = tool(
    async (input) =>
      runToolWithProgress(
        ctx,
        'estimate_route',
        'Đang ước tính khoảng cách và thời gian di chuyển...',
        'Đã ước tính lộ trình di chuyển.',
        async () => {
          const straightLineKm = haversineKm(
            input.originLat,
            input.originLng,
            input.destLat,
            input.destLng,
          );
          const vehicle = input.vehicle ?? 'bike';
          const avgSpeedKmH = vehicle === 'bike' ? 28 : 35;
          const estimatedRoadMinutes = Math.max(
            1,
            Math.round(((straightLineKm * 1.25) / avgSpeedKmH) * 60),
          );

          if (!input.detailed) {
            return {
              mode: 'haversine',
              vehicle,
              straightLineKm,
              estimatedRoadMinutes,
            };
          }

          if (ctx.routeCallsCount >= ctx.maxDirectionsCalls) {
            return {
              mode: 'haversine_cap_fallback',
              vehicle,
              straightLineKm,
              estimatedRoadMinutes,
              note: `Đã đạt giới hạn ${ctx.maxDirectionsCalls} lượt gọi chỉ đường chi tiết trong phiên; dùng khoảng cách ước tính.`,
            };
          }

          ctx.routeCallsCount += 1;
          try {
            const directions = await deps.mapService.getDirections(
              `${input.originLat},${input.originLng}`,
              `${input.destLat},${input.destLng}`,
              vehicle,
            );
            const leg = directions?.routes?.[0]?.legs?.[0];
            if (leg) {
              return {
                mode: 'goong_directions',
                vehicle,
                straightLineKm,
                distanceText: leg.distance?.text ?? null,
                distanceMeters: leg.distance?.value ?? null,
                durationText: leg.duration?.text ?? null,
                durationSeconds: leg.duration?.value ?? null,
              };
            }
          } catch {
            // Degrade cleanly to Haversine fallback on Goong 429 or upstream errors.
          }

          return {
            mode: 'haversine_fallback',
            vehicle,
            straightLineKm,
            estimatedRoadMinutes,
            note: 'Không lấy được tuyến chi tiết từ bản đồ lúc này; sử dụng khoảng cách ước tính.',
          };
        },
      ),
    {
      name: 'estimate_route',
      description:
        'Ước tính khoảng cách và thời gian di chuyển giữa hai tọa độ. Mặc định dùng tính toán nhanh không tốn quota; chỉ bật detailed=true cho tuyến đường đã chọn trong lịch trình.',
      schema: z.object({
        originLat: z.number().min(-90).max(90),
        originLng: z.number().min(-180).max(180),
        destLat: z.number().min(-90).max(90),
        destLng: z.number().min(-180).max(180),
        vehicle: z.enum(['bike', 'car', 'taxi', 'hd']).optional(),
        detailed: z.boolean().optional(),
      }),
    },
  );

  const proposeItinerary = tool(
    async ({ title, description, areaName, days }) =>
      runToolWithProgress(
        ctx,
        'propose_itinerary',
        'Đang kiểm chứng và chuẩn bị tuyến chuyến tham quan...',
        'Đã kiểm chứng tuyến chuyến tham quan đề xuất.',
        async () => {
          const invalidIds: Array<{ entityType: string; entityId: string }> = [];
          const outOfRangeStops: Array<{
            name: string;
            distanceKm: number;
            maxKm: number;
          }> = [];
          const verifiedDays: ItineraryDay[] = [];
          const proposedEntityKeys: Array<{
            entityType: 'tourism' | 'service';
            categorySlugOrCode: string | null;
            categoryName: string | null;
            serviceTypeName?: string | null;
          }> = [];
          let stopCount = 0;

          const config = ctx.tripPlanConfig;
          if (
            config?.daysCount &&
            config.daysCount >= 1 &&
            days.length !== config.daysCount
          ) {
            return {
              accepted: false,
              error: `Người dùng yêu cầu lịch trình ${config.daysCount} ngày, nhưng đề xuất hiện có ${days.length} ngày. Vui lòng điều chỉnh đúng ${config.daysCount} ngày.`,
            };
          }

          const sequencePref = config?.sequencePreference ?? 'balanced';

          for (const day of days) {
            const verifiedStops = [];
            const dayKinds: Array<'tourism' | 'food' | 'other'> = [];

            for (const stop of day.stops) {
              const key = `${stop.entityType}:${stop.entityId}`;
              const grounded = ctx.evidenceRegistry.get(key);
              if (!grounded) {
                invalidIds.push({
                  entityType: stop.entityType,
                  entityId: stop.entityId,
                });
                continue;
              }

              let maxKmForStop: number | null = null;
              if (grounded.entityType === 'tourism') {
                if (
                  config?.tourism?.anchor === 'user_location' &&
                  typeof config.tourism.maxDistanceKm === 'number'
                ) {
                  maxKmForStop = config.tourism.maxDistanceKm;
                }
              } else {
                const matchedSvc = findMatchingServiceConstraintForEntity(
                  config,
                  grounded,
                );
                if (
                  matchedSvc?.anchor === 'user_location' &&
                  typeof matchedSvc.maxDistanceKm === 'number'
                ) {
                  maxKmForStop = matchedSvc.maxDistanceKm;
                }
              }

              if (
                maxKmForStop !== null &&
                ctx.userLocation &&
                Array.isArray(grounded.coordinates) &&
                grounded.coordinates.length >= 2
              ) {
                const distKm = haversineKm(
                  ctx.userLocation.lat,
                  ctx.userLocation.lng,
                  grounded.coordinates[1],
                  grounded.coordinates[0],
                );
                if (distKm > maxKmForStop * 1.05) {
                  outOfRangeStops.push({
                    name: grounded.name,
                    distanceKm: distKm,
                    maxKm: maxKmForStop,
                  });
                }
              }

              if (grounded.entityType === 'tourism') {
                dayKinds.push('tourism');
              } else if (isFoodServiceEntity(grounded)) {
                dayKinds.push('food');
              } else {
                dayKinds.push('other');
              }

              proposedEntityKeys.push(grounded);
              stopCount += 1;
              verifiedStops.push({
                period: stop.period,
                entityType: stop.entityType,
                entityId: grounded.id,
                name: grounded.name,
                address: grounded.address,
                categoryName: grounded.serviceTypeName ?? grounded.categoryName,
                coordinates: grounded.coordinates,
                ...(grounded.thumbnailUrl
                  ? { thumbnailUrl: grounded.thumbnailUrl }
                  : {}),
                ...(grounded.entityType === 'service' &&
                grounded.currentlyOnline !== undefined
                  ? { currentlyOnline: grounded.currentlyOnline }
                  : {}),
                note: sanitizeUntrustedText(stop.note, 260),
              });
            }

            if (sequencePref === 'play_then_eat') {
              let seenFood = false;
              for (const k of dayKinds) {
                if (k === 'food') seenFood = true;
                else if (k === 'tourism' && seenFood) {
                  return {
                    accepted: false,
                    error: `Người dùng yêu cầu đi chơi/tham quan trước rồi đi ăn sau. Vui lòng sắp xếp lại các điểm tham quan trước các điểm ăn uống trong Ngày ${day.day}.`,
                  };
                }
              }
            } else if (sequencePref === 'eat_then_play') {
              let seenTourism = false;
              for (const k of dayKinds) {
                if (k === 'tourism') seenTourism = true;
                else if (k === 'food' && seenTourism) {
                  return {
                    accepted: false,
                    error: `Người dùng yêu cầu đi ăn trước rồi đi chơi/tham quan sau. Vui lòng sắp xếp lại các điểm ăn uống trước các điểm tham quan trong Ngày ${day.day}.`,
                  };
                }
              }
            }

            verifiedDays.push({
              day: day.day,
              title: sanitizeUntrustedText(day.title, 160),
              stops: verifiedStops,
            });
          }

          if (invalidIds.length > 0) {
            return {
              accepted: false,
              error:
                'Lịch trình chứa ID chưa từng xuất hiện từ kết quả công cụ thật. Chỉ được dùng đúng UUID do search_tourism_places / search_services_catalog / get_*_detail trả về.',
              invalidIds,
            };
          }

          if (outOfRangeStops.length > 0) {
            const maxExpected = outOfRangeStops[0]!.maxKm;
            return {
              accepted: false,
              error: `Lịch trình chứa điểm vượt quá giới hạn khoảng cách ${formatRadiusLabel(maxExpected)} đã cấu hình: ${outOfRangeStops.map((s) => `${s.name} (${s.distanceKm} km > ${formatRadiusLabel(s.maxKm)})`).join(', ')}. Hãy thay bằng điểm nằm trong phạm vi đó.`,
              outOfRangeStops,
            };
          }

          if (config?.services?.length) {
            for (const svcRule of config.services) {
              if (!svcRule.minCount || svcRule.minCount < 1) continue;
              const matchesRule = (e: {
                entityType: 'tourism' | 'service';
                categorySlugOrCode?: string | null;
                categoryName?: string | null;
                serviceTypeName?: string | null;
              }) => {
                if (e.entityType !== 'service') return false;
                if (!svcRule.categorySlugOrCode || svcRule.categorySlugOrCode === 'all') {
                  return true;
                }
                return (
                  findMatchingServiceConstraintForEntity(
                    {
                      ...config,
                      services: [svcRule],
                    },
                    e,
                  ) !== null
                );
              };

              const proposedMatches = proposedEntityKeys.filter(matchesRule).length;
              if (proposedMatches >= svcRule.minCount) continue;

              const availableInRange = [...ctx.evidenceRegistry.values()].filter((e) => {
                if (!matchesRule(e)) return false;
                if (
                  svcRule.anchor === 'user_location' &&
                  typeof svcRule.maxDistanceKm === 'number' &&
                  ctx.userLocation &&
                  Array.isArray(e.coordinates) &&
                  e.coordinates.length >= 2
                ) {
                  return (
                    haversineKm(
                      ctx.userLocation.lat,
                      ctx.userLocation.lng,
                      e.coordinates[1],
                      e.coordinates[0],
                    ) <=
                    svcRule.maxDistanceKm * 1.05
                  );
                }
                return true;
              }).length;

              if (availableInRange >= svcRule.minCount) {
                return {
                  accepted: false,
                  error: `Lịch trình chưa có đủ tối thiểu ${svcRule.minCount} dịch vụ phù hợp (${svcRule.categorySlugOrCode || 'dịch vụ'}) đã tìm thấy trong phạm vi yêu cầu.`,
                };
              }
            }
          }

          const fallbackTitle =
            verifiedDays[0]?.title ||
            (verifiedDays.length > 1
              ? `Chuyến tham quan ${verifiedDays.length} ngày`
              : 'Chuyến tham quan gợi ý');
          const resolvedTitle =
            sanitizeUntrustedText(title, 160) || fallbackTitle;
          const resolvedArea = sanitizeUntrustedText(areaName, 120) || null;
          const resolvedDescription =
            sanitizeUntrustedText(description, 400) || null;

          ctx.proposedItinerary = verifiedDays;
          ctx.proposedTourDraft = {
            title: resolvedTitle,
            description: resolvedDescription,
            areaName: resolvedArea,
            days: verifiedDays,
            requiresConfirmation: true,
          };
          return {
            accepted: true,
            title: resolvedTitle,
            dayCount: verifiedDays.length,
            stopCount,
            requiresUserConfirmation: true,
            hint: 'Lịch trình đã sẵn sàng nạp xem trước lên bản đồ. Hãy hỏi ngắn gọn xem người dùng có muốn xác nhận lưu chuyến tham quan này không.',
          };
        },
      ),
    {
      name: 'propose_itinerary',
      description:
        'Đăng ký cấu trúc chuyến tham quan gợi ý theo ngày/buổi để hiển thị tuyến đánh số lên bản đồ và cho phép người dùng xác nhận lưu. Mọi entityId bắt buộc phải lấy nguyên văn từ kết quả các công cụ tìm kiếm/chi tiết đã gọi trước đó.',
      schema: z.object({
        title: z
          .string()
          .min(1)
          .max(160)
          .optional()
          .describe(
            'Tên ngắn gọn cho chuyến tham quan, ví dụ: Chuyến tham quan & ẩm thực Cần Thơ 1 ngày',
          ),
        description: z
          .string()
          .max(400)
          .optional()
          .describe('Tóm tắt ngắn mục tiêu chuyến tham quan'),
        areaName: z
          .string()
          .max(120)
          .optional()
          .describe('Khu vực chính của chuyến tham quan, ví dụ: Ninh Kiều, Cần Thơ'),
        days: z
          .array(
            z.object({
              day: z.number().int().min(1).max(14),
              title: z.string().min(1).max(160),
              stops: z
                .array(
                  z.object({
                    period: z.enum([
                      'morning',
                      'noon',
                      'afternoon',
                      'evening',
                      'any',
                    ]),
                    entityType: z.enum(['tourism', 'service']),
                    entityId: z.string().uuid(),
                    note: z.string().max(260),
                  }),
                )
                .max(12),
            }),
          )
          .min(1)
          .max(14),
      }),
    },
  );

  const draftPublicServiceRequest = tool(
    async (input) =>
      runToolWithProgress(
        ctx,
        'draft_public_service_request',
        'Đang soạn sẵn mẫu yêu cầu công khai để bạn xác nhận...',
        'Đã soạn xong bản nháp yêu cầu công khai.',
        async () => {
          const allowedSlugs = new Set([
            'sua-chua-cuu-ho',
            'di-chuyen',
            'van-tai',
          ]);
          const slug = input.categorySlug.trim().toLowerCase();
          if (!allowedSlugs.has(slug)) {
            return {
              accepted: false,
              error:
                'Chỉ hỗ trợ soạn yêu cầu công khai cho các danh mục: sua-chua-cuu-ho, di-chuyen, van-tai.',
            };
          }

          const pickupLat =
            typeof input.pickupLat === 'number' &&
            Number.isFinite(input.pickupLat)
              ? input.pickupLat
              : ctx.userLocation?.lat;
          const pickupLng =
            typeof input.pickupLng === 'number' &&
            Number.isFinite(input.pickupLng)
              ? input.pickupLng
              : ctx.userLocation?.lng;

          if (
            typeof pickupLat !== 'number' ||
            typeof pickupLng !== 'number' ||
            !Number.isFinite(pickupLat) ||
            !Number.isFinite(pickupLng)
          ) {
            return {
              accepted: false,
              error:
                'Chưa có tọa độ vị trí hiện tại của người dùng để điền vào yêu cầu công khai. Hãy nhắc người dùng bật định vị hoặc chọn vị trí trên bản đồ.',
            };
          }

          const cats = await deps.servicesService.getCategories();
          const matched = (Array.isArray(cats) ? cats : []).find(
            (c: any) => c.isActive !== false && c.slug === slug,
          );
          if (!matched?.id) {
            return {
              accepted: false,
              error: `Không tìm thấy danh mục hoạt động '${slug}' trên hệ thống.`,
            };
          }

          const rawDuration = Number(input.durationSeconds ?? 600);
          const durationSeconds =
            rawDuration <= 300 ? 300 : rawDuration <= 600 ? 600 : 900;
          const requirement = sanitizeUntrustedText(input.requirement, 500);
          if (!requirement) {
            return {
              accepted: false,
              error: 'Cần mô tả ngắn gọn tình huống hoặc nhu cầu của người dùng.',
            };
          }

          const draft = {
            categoryId: String(matched.id),
            categorySlug: slug,
            categoryName: sanitizeUntrustedText(matched.name, 100) || slug,
            requirement,
            pickup: { lat: pickupLat, lng: pickupLng },
            pickupLabel:
              sanitizeUntrustedText(input.pickupLabel, 180) ||
              (ctx.currentProvince
                ? `Vị trí hiện tại của bạn (${ctx.currentProvince})`
                : 'Vị trí hiện tại của bạn'),
            durationSeconds,
            urgencyNote: sanitizeUntrustedText(input.urgencyNote, 180) || null,
            requiresConfirmation: true as const,
          };

          ctx.proposedPublicRequestDraft = draft;
          return {
            accepted: true,
            draft,
            note: 'Đây mới chỉ là bản nháp yêu cầu công khai, CHƯA gửi lên hệ thống. Hãy mời người dùng kiểm tra và bấm nút "Xác nhận gửi yêu cầu công khai" ngay bên dưới.',
          };
        },
      ),
    {
      name: 'draft_public_service_request',
      description:
        'Soạn sẵn bản nháp Yêu cầu công khai (chỉ soạn nháp, KHÔNG tự gửi vào hệ thống) cho tình huống khẩn cấp hoặc khi chưa có dịch vụ trực tuyến (hỗ trợ sua-chua-cuu-ho, di-chuyen, van-tai). Người dùng sẽ xem lại và bấm xác nhận gửi trực tiếp.',
      schema: z.object({
        categorySlug: z
          .enum(['sua-chua-cuu-ho', 'di-chuyen', 'van-tai'])
          .describe('Danh mục yêu cầu công khai phù hợp nhất'),
        requirement: z
          .string()
          .min(4)
          .max(500)
          .describe(
            'Nội dung yêu cầu viết ở ngôi thứ nhất tự nhiên như chính khách hàng nhắn cho thợ/tài xế (VD: "Xe mình bị hỏng trên cao tốc buổi tối, cần cứu hộ gấp." hoặc "Điều hòa nhà mình bị hỏng, cần thợ đến kiểm tra tại chỗ."). KHÔNG dùng các cụm "của bạn", "người dùng", "quanh khu vực của bạn".',
          ),
        durationSeconds: z
          .number()
          .int()
          .min(300)
          .max(900)
          .optional()
          .describe('Thời hạn chờ nhận đề nghị (300=5 phút, 600=10 phút, 900=15 phút)'),
        pickupLat: z.number().min(-90).max(90).optional(),
        pickupLng: z.number().min(-180).max(180).optional(),
        pickupLabel: z.string().max(180).optional(),
        urgencyNote: z.string().max(180).optional(),
      }),
    },
  );

  const presentRecommendations = tool(
    async (input) =>
      runToolWithProgress(
        ctx,
        'present_recommendations',
        'Đang chọn lọc danh sách gợi ý phù hợp...',
        'Đã chốt danh sách gợi ý.',
        async () => {
          const accepted: Array<{
            entityType: 'tourism' | 'service';
            id: string;
            note?: string | null;
          }> = [];
          const rejectedIds: string[] = [];
          const seen = new Set<string>();

          for (const raw of input.items ?? []) {
            const key = `${raw.entityType}:${raw.id}`;
            if (seen.has(key)) continue;
            if (!ctx.evidenceRegistry.has(key)) {
              rejectedIds.push(raw.id);
              continue;
            }
            seen.add(key);
            accepted.push({
              entityType: raw.entityType,
              id: raw.id,
              note: raw.note ? sanitizeUntrustedText(raw.note, 260) : null,
            });
          }

          ctx.presentedRecommendations = accepted;
          return {
            ok: true,
            acceptedCount: accepted.length,
            rejectedIds,
          };
        },
      ),
    {
      name: 'present_recommendations',
      description:
        'Chốt tường minh danh sách địa điểm/dịch vụ bạn THỰC SỰ muốn hiển thị thẻ gợi ý cho người dùng (không dùng cho lịch trình nhiều chặng). Chỉ đưa vào các ID phù hợp nhất từ kết quả tìm kiếm vừa gọi — TUYỆT ĐỐI không đưa dịch vụ đã bị loại trừ, bị người dùng từ chối, hoặc dịch vụ của chính người dùng khi họ tìm quán khác. Nếu không có mục nào phù hợp, truyền items: [].',
      schema: z.object({
        items: z
          .array(
            z.object({
              entityType: z.enum(['tourism', 'service']),
              id: z.string().uuid(),
              note: z.string().max(260).optional(),
            }),
          )
          .max(12),
      }),
    },
  );

  const publicTools: StructuredToolInterface[] = [
    configureTripConstraints,
    listCatalogTaxonomies,
    geocodeArea,
    searchTourismPlaces,
    getTourismPlaceDetail,
    searchServicesCatalog,
    getServiceDetail,
    getServiceReviewsSummary,
    estimateRoute,
    proposeItinerary,
    presentRecommendations,
    draftPublicServiceRequest,
  ];

  const hasAuthUser = Boolean(ctx.actor.isAuthenticated && ctx.actor.userId);
  const hasAuthSession = Boolean(hasAuthUser && ctx.actor.sessionId);

  if (!hasAuthUser) {
    return publicTools;
  }

  const tools: StructuredToolInterface[] = [...publicTools];

  if (hasAuthSession && deps.accountLocationService) {
    const getMySavedLocation = tool(
      async () =>
        runToolWithProgress(
          ctx,
          'get_my_saved_location',
          'Đang kiểm tra vị trí hiện tại của tài khoản...',
          'Đã kiểm tra vị trí tài khoản.',
          async () => {
            if (
              !ctx.actor.isAuthenticated ||
              !ctx.actor.userId ||
              !ctx.actor.sessionId
            ) {
              return {
                available: false,
                error: 'Cần đăng nhập với phiên hợp lệ để đọc vị trí tài khoản.',
              };
            }
            const res = await deps.accountLocationService!.get({
              id: ctx.actor.userId,
              sessionId: ctx.actor.sessionId,
            } as AuthenticatedUser);
            if (!res?.location) {
              return { available: false, location: null };
            }
            return {
              available: true,
              location: {
                lat: res.location.lat,
                lng: res.location.lng,
                source: res.location.source,
              },
            };
          },
        ),
      {
        name: 'get_my_saved_location',
        description:
          'Lấy tọa độ hiện tại gắn với tài khoản đang đăng nhập (chỉ dùng khi người dùng muốn tìm quanh vị trí hiện tại mà không gửi kèm tọa độ).',
        schema: z.object({}),
      },
    );
    tools.push(getMySavedLocation);
  }

  if (deps.connectionsService || deps.bookingService) {
    const getMyRecentConnections = tool(
      async () =>
        runToolWithProgress(
          ctx,
          'get_my_recent_connections',
          'Đang xem tóm tắt các kết nối gần đây của bạn...',
          'Đã kiểm tra lịch sử kết nối.',
          async () => {
            const actorId = ctx.actor.userId;
            if (!ctx.actor.isAuthenticated || !actorId) {
              return {
                error: 'Cần đăng nhập để đọc lịch sử kết nối cá nhân.',
              };
            }

            const [connMine, bookingSnap] = await Promise.all([
              deps.connectionsService
                ? deps.connectionsService.mine(actorId)
                : Promise.resolve({ sessions: [] }),
              deps.bookingService
                ? deps.bookingService.snapshot(actorId)
                : Promise.resolve({ requests: [] }),
            ]);

            const connectionSessions = (
              Array.isArray((connMine as any)?.sessions)
                ? (connMine as any).sessions
                : []
            )
              .slice(0, 5)
              .map((s: any) => ({
                id: s.id,
                kind: s.kind,
                status: s.status,
                serviceId: s.serviceId ?? null,
                serviceName: sanitizeUntrustedText(s.serviceName, 160) || null,
                createdAt: s.createdAt ?? null,
              }));

            // Strict ownership isolation: exclude other users' public radar requests!
            const ownBookingRequests = (
              Array.isArray((bookingSnap as any)?.requests)
                ? (bookingSnap as any).requests
                : []
            )
              .filter((r: any) => r?.customerId === actorId)
              .slice(0, 5)
              .map((r: any) => ({
                id: r.id,
                requestKind: r.requestKind ?? 'RIDE',
                status: r.status,
                serviceId: r.serviceId ?? null,
                categoryId: r.categoryId ?? null,
                createdAt: r.createdAt ?? null,
              }));

            return {
              connectionSessions,
              ownBookingRequests,
            };
          },
        ),
      {
        name: 'get_my_recent_connections',
        description:
          'Xem tóm tắt tối đa 5 phiên kết nối và 5 yêu cầu đặt xe/hỗ trợ gần đây của chính tài khoản đang đăng nhập.',
        schema: z.object({}),
      },
    );
    tools.push(getMyRecentConnections);
  }

  if (deps.toursService) {
    const listMyTours = tool(
      async ({ status, limit, includeLatestDetail }) =>
        runToolWithProgress(
          ctx,
          'list_my_tours',
          'Đang kiểm tra các chuyến tham quan bạn đã lưu...',
          'Đã đọc danh sách chuyến tham quan cá nhân.',
          async () => {
            const actorId = ctx.actor.userId;
            if (!ctx.actor.isAuthenticated || !actorId) {
              return {
                available: false,
                error: 'Cần đăng nhập để xem các chuyến tham quan đã lưu.',
              };
            }
            const cappedLimit = Math.max(1, Math.min(10, limit ?? 10));
            try {
              const res = await deps.toursService!.listMine(actorId, {
                status: status ?? 'ACTIVE',
                limit: cappedLimit,
              });

              let activeTourDetail: ReturnType<
                typeof hydrateSavedTourIntoContext
              > | null = null;
              const shouldHydrateFirst =
                includeLatestDetail !== false &&
                res.items.length > 0 &&
                typeof deps.toursService?.getById === 'function';

              if (shouldHydrateFirst) {
                try {
                  const latestDetail = await deps.toursService!.getById!(
                    actorId,
                    res.items[0]!.id,
                  );
                  activeTourDetail = hydrateSavedTourIntoContext(
                    ctx,
                    latestDetail,
                  );
                } catch {
                  // Best-effort detail hydration; keep summary list intact.
                }
              }

              return {
                available: true,
                total: res.total,
                tours: res.items.map((t) => ({
                  id: t.id,
                  title: sanitizeUntrustedText(t.title, 160),
                  areaName: t.areaName
                    ? sanitizeUntrustedText(t.areaName, 120)
                    : null,
                  source: t.source,
                  status: t.status,
                  daysCount: t.daysCount,
                  stopsCount: t.stopsCount,
                  previewStopNames: t.previewStopNames,
                  updatedAt: t.updatedAt,
                })),
                ...(activeTourDetail
                  ? {
                      activeTourDetail,
                      mapLoaded: activeTourDetail.days.length > 0,
                    }
                  : {}),
              };
            } catch {
              return { available: false, total: 0, tours: [] };
            }
          },
        ),
      {
        name: 'list_my_tours',
        description:
          'Xem danh sách tối đa 10 chuyến tham quan đã lưu của chính tài khoản đang đăng nhập (chỉ đọc) và tự nạp chi tiết từng ngày/điểm của chuyến gần nhất lên bản đồ khi cần.',
        schema: z.object({
          status: z.enum(['ACTIVE', 'ARCHIVED', 'ALL']).optional(),
          limit: z.number().int().min(1).max(10).optional(),
          includeLatestDetail: z.boolean().optional(),
        }),
      },
    );
    tools.push(listMyTours);

    if (typeof deps.toursService.getById === 'function') {
      const getMyTourDetail = tool(
        async ({ tourId }) =>
          runToolWithProgress(
            ctx,
            'get_my_tour_detail',
            'Đang tải chi tiết chuyến tham quan lên bản đồ...',
            'Đã nạp chi tiết chuyến tham quan theo từng ngày.',
            async () => {
              const actorId = ctx.actor.userId;
              if (!ctx.actor.isAuthenticated || !actorId) {
                return {
                  found: false,
                  error: 'Cần đăng nhập để xem chi tiết chuyến tham quan.',
                };
              }
              if (!UUID_REGEX.test(tourId)) {
                return {
                  found: false,
                  error: 'Mã chuyến tham quan không hợp lệ.',
                };
              }
              try {
                const detail = await deps.toursService!.getById!(
                  actorId,
                  tourId,
                );
                const hydrated = hydrateSavedTourIntoContext(ctx, detail);
                return {
                  found: true,
                  mapLoaded: hydrated.days.length > 0,
                  tour: hydrated,
                };
              } catch {
                return {
                  found: false,
                  error:
                    'Không tìm thấy chuyến tham quan thuộc tài khoản hiện tại.',
                };
              }
            },
          ),
        {
          name: 'get_my_tour_detail',
          description:
            'Tải chi tiết từng ngày và từng điểm dừng của một chuyến tham quan đã lưu (theo tourId từ list_my_tours) để hiển thị thẻ tương tác và tuyến trên bản đồ.',
          schema: z.object({
            tourId: z.string().min(1).max(80),
          }),
        },
      );
      tools.push(getMyTourDetail);
    }
  }

  return tools;
}
