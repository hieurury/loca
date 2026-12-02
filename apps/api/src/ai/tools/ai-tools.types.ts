import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy.js';
import type { LlmTripPlanConfig } from '../graph/constraints.util.js';

export type ActorRole = 'GUEST' | 'USER' | 'ADMIN';

export interface ActorContext {
  role: ActorRole;
  userId: string | null;
  sessionId: string | null;
  isAuthenticated: boolean;
}

export interface GroundedEntity {
  key: string;
  entityType: 'tourism' | 'service';
  id: string;
  name: string;
  categorySlugOrCode: string | null;
  categoryName: string | null;
  serviceTypeName?: string | null;
  address: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl?: string | null;
  distanceKm?: number | null;
  currentlyOnline?: boolean;
  sourceLabel: string;
}

export type MissingDataReasonCode =
  | 'NO_MATCHING_CATEGORY'
  | 'NO_DATA_IN_AREA'
  | 'NO_ONLINE_SERVICE_NOW';

export interface MissingDataItem {
  category?: string;
  area?: string;
  reasonCode: MissingDataReasonCode;
  reason: string;
}

export interface ItineraryStop {
  period: 'morning' | 'noon' | 'afternoon' | 'evening' | 'any';
  entityType: 'tourism' | 'service';
  entityId: string;
  name: string;
  address?: string | null;
  categoryName?: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl?: string | null;
  currentlyOnline?: boolean;
  note: string;
}

export interface ItineraryDay {
  day: number;
  title: string;
  stops: ItineraryStop[];
}

export interface ProposedTourDraft {
  title: string;
  description: string | null;
  areaName: string | null;
  days: ItineraryDay[];
  requiresConfirmation: boolean;
  savedTourId?: string | null;
}

export interface ToolProgressEvent {
  stage: 'tool_start' | 'tool_end';
  tool: string;
  label: string;
}

export type RetrievalMode =
  | 'hybrid_vector'
  | 'postgis_lexical'
  | 'postgis_lexical_fallback';

export interface AiToolExecutionContext {
  actor: ActorContext;
  evidenceRegistry: Map<string, GroundedEntity>;
  missingData: MissingDataItem[];
  proposedItinerary: ItineraryDay[] | null;
  proposedTourDraft: ProposedTourDraft | null;
  routeCallsCount: number;
  maxDirectionsCalls: number;
  retrievalMode: RetrievalMode;
  userLocation?: { lat: number; lng: number } | null;
  currentProvince?: string | null;
  tripPlanConfig: LlmTripPlanConfig | null;
  onProgress?: (event: ToolProgressEvent) => void;
}

export function createGuestActor(): ActorContext {
  return {
    role: 'GUEST',
    userId: null,
    sessionId: null,
    isAuthenticated: false,
  };
}

export function createActorFromUser(
  user?: Partial<AuthenticatedUser> | null,
): ActorContext {
  if (!user || typeof user.id !== 'string' || !user.id.trim()) {
    return createGuestActor();
  }
  if (user.deletedAt) {
    return createGuestActor();
  }
  if (user.status !== undefined && user.status !== 'ACTIVE') {
    return createGuestActor();
  }
  const role: ActorRole = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
  const sessionId =
    typeof user.sessionId === 'string' && user.sessionId.trim()
      ? user.sessionId.trim()
      : null;

  return {
    role,
    userId: user.id.trim(),
    sessionId,
    isAuthenticated: true,
  };
}

export function createToolExecutionContext(
  actor: ActorContext,
  options: {
    maxDirectionsCalls?: number;
    retrievalMode?: RetrievalMode;
    userLocation?: { lat: number; lng: number } | null;
    currentProvince?: string | null;
    tripPlanConfig?: LlmTripPlanConfig | null;
    onProgress?: (event: ToolProgressEvent) => void;
  } = {},
): AiToolExecutionContext {
  return {
    actor,
    evidenceRegistry: new Map<string, GroundedEntity>(),
    missingData: [],
    proposedItinerary: null,
    proposedTourDraft: null,
    routeCallsCount: 0,
    maxDirectionsCalls: Math.max(0, options.maxDirectionsCalls ?? 3),
    retrievalMode: options.retrievalMode ?? 'postgis_lexical',
    userLocation: options.userLocation ?? null,
    currentProvince: options.currentProvince ?? null,
    tripPlanConfig: options.tripPlanConfig ?? null,
    onProgress: options.onProgress,
  };
}

export function registerGroundedEntity(
  ctx: AiToolExecutionContext,
  entity: Omit<GroundedEntity, 'key'>,
): GroundedEntity {
  const key = `${entity.entityType}:${entity.id}`;
  const existing = ctx.evidenceRegistry.get(key);
  const merged: GroundedEntity = {
    key,
    entityType: entity.entityType,
    id: entity.id,
    name: entity.name || existing?.name || 'Địa điểm',
    categorySlugOrCode:
      entity.categorySlugOrCode ?? existing?.categorySlugOrCode ?? null,
    categoryName: entity.categoryName ?? existing?.categoryName ?? null,
    serviceTypeName:
      entity.serviceTypeName ?? existing?.serviceTypeName ?? null,
    address: entity.address ?? existing?.address ?? null,
    coordinates: entity.coordinates ?? existing?.coordinates ?? null,
    thumbnailUrl: entity.thumbnailUrl ?? existing?.thumbnailUrl ?? null,
    distanceKm:
      entity.distanceKm !== undefined
        ? entity.distanceKm
        : (existing?.distanceKm ?? null),
    currentlyOnline: entity.currentlyOnline ?? existing?.currentlyOnline,
    sourceLabel: entity.sourceLabel,
  };
  ctx.evidenceRegistry.set(key, merged);
  return merged;
}

export function recordMissingData(
  ctx: AiToolExecutionContext,
  item: MissingDataItem,
): void {
  const duplicate = ctx.missingData.some(
    (m) =>
      m.reasonCode === item.reasonCode &&
      (m.category ?? '') === (item.category ?? '') &&
      (m.area ?? '') === (item.area ?? ''),
  );
  if (!duplicate) {
    ctx.missingData.push(item);
  }
}

export function sanitizeUntrustedText(value: unknown, maxLen = 400): string {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean'
  ) {
    return '';
  }
  const raw = String(value);
  let normalized = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    normalized += code <= 0x1f || code === 0x7f ? ' ' : raw[i];
  }
  const cleaned = normalized.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 3)).trimEnd()}...`;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 100) / 100;
}
