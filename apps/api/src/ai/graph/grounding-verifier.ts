import type { AiProviderId } from '../ai.config.js';
import {
  type AiToolExecutionContext,
  type FocusedEntityDetail,
  type GroundedEntity,
  type ItineraryDay,
  type ItineraryStop,
  type MissingDataItem,
  type ProposedPublicRequestDraft,
  type ProposedTourDraft,
  type RetrievalMode,
  sanitizeUntrustedText,
} from '../tools/index.js';
import { formatTripPlanConfigSummary } from './constraints.util.js';
import {
  detectOutOfScopeAnswerLeakage,
  OUT_OF_SCOPE_REFUSAL_MESSAGE,
} from './scope-guard.js';

export interface AiReferenceItem {
  entityType: 'tourism' | 'service';
  id: string;
  name: string;
  categorySlug?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  serviceTypeName?: string | null;
  address?: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl?: string | null;
  distanceKm?: number | null;
  currentlyOnline?: boolean;
  isOwnedByCurrentUser?: boolean;
  hasRoute?: boolean;
  ratingAverage?: number | null;
  reviewCount?: number | null;
  sourceLabel: string;
}

export type AiMapAction =
  | {
      type: 'focus_map';
      label: string;
      entityIds: string[];
    }
  | {
      type: 'navigate';
      label: string;
      entityType: 'tourism' | 'service';
      entityId: string;
      coordinates: [number, number] | null;
    }
  | {
      type: 'open_detail';
      label: string;
      entityType: 'tourism' | 'service';
      entityId: string;
    }
  | {
      type: 'show_service_route';
      label: string;
      serviceId: string;
    };

export interface AiStructuredPayload {
  itinerary: ItineraryDay[];
  references: AiReferenceItem[];
  missingData: MissingDataItem[];
  actions: AiMapAction[];
  tourDraft?: ProposedTourDraft;
  publicRequestDraft?: ProposedPublicRequestDraft;
  focusedEntity?: FocusedEntityDetail;
  appliedConstraints?: string[];
  followUpSuggestions?: string[];
  verifiedAnswer?: string;
}

export interface AiUsageMeta {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated: boolean;
}

export interface AiResponseMeta {
  providerUsed: AiProviderId | null;
  modelName?: string | null;
  failoverOccurred: boolean;
  retrievalMode: RetrievalMode;
  stepsUsed: number;
  durationMs: number;
  outOfScope?: boolean;
  usage?: AiUsageMeta;
}

export interface AiChatResponse extends AiStructuredPayload {
  answer: string;
  meta: AiResponseMeta;
}

export interface AiStreamStatusPayload {
  stage: 'planning' | 'tool_start' | 'tool_end' | 'verifying';
  tool: string;
  label: string;
}

export interface AiStreamDeltaPayload {
  text: string;
}

export interface AiStreamDonePayload {
  meta: AiResponseMeta;
}

export interface AiStreamErrorPayload {
  code:
    | 'STREAM_INTERRUPTED'
    | 'AI_UNAVAILABLE'
    | 'RATE_LIMITED'
    | 'AI_DISABLED'
    | 'BAD_REQUEST'
    | 'INTERNAL_ERROR';
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export type AiStreamEvent =
  | { event: 'status'; data: AiStreamStatusPayload }
  | { event: 'delta'; data: AiStreamDeltaPayload }
  | { event: 'structured'; data: AiStructuredPayload }
  | { event: 'done'; data: AiStreamDonePayload }
  | { event: 'error'; data: AiStreamErrorPayload };

function hasValidCoordinates(
  coords: [number, number] | null | undefined,
): coords is [number, number] {
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  );
}

function toReferenceItem(entity: GroundedEntity): AiReferenceItem {
  const base: AiReferenceItem = {
    entityType: entity.entityType,
    id: entity.id,
    name: entity.name,
    categoryName: entity.categoryName,
    ...(entity.serviceTypeName
      ? { serviceTypeName: entity.serviceTypeName }
      : {}),
    address: entity.address,
    coordinates: entity.coordinates,
    ...(entity.thumbnailUrl ? { thumbnailUrl: entity.thumbnailUrl } : {}),
    ...(entity.distanceKm !== undefined && entity.distanceKm !== null
      ? { distanceKm: entity.distanceKm }
      : {}),
    ...(entity.ratingAverage !== undefined && entity.ratingAverage !== null
      ? { ratingAverage: entity.ratingAverage }
      : {}),
    ...(entity.reviewCount !== undefined && entity.reviewCount !== null
      ? { reviewCount: entity.reviewCount }
      : {}),
    sourceLabel: entity.sourceLabel,
  };
  if (entity.entityType === 'service') {
    base.categorySlug = entity.categorySlugOrCode;
    if (entity.currentlyOnline !== undefined) {
      base.currentlyOnline = entity.currentlyOnline;
    }
    if (entity.isOwnedByCurrentUser) {
      base.isOwnedByCurrentUser = true;
    }
    if (entity.hasRoute) {
      base.hasRoute = true;
    }
  } else {
    base.categoryCode = entity.categorySlugOrCode;
  }
  return base;
}

export function normalizeVietnameseStatusTerms(text: string): string {
  if (!text) return '';
  return text
    .replace(/\(\s*OFFLINE\s*\)/gi, '(chưa mở trực tuyến)')
    .replace(/\(\s*ONLINE\s*\)/gi, '(đang mở trực tuyến)')
    .replace(/\(\s*(?:APPROVED|PUBLISHED)\s*\)/gi, '')
    .replace(/(?<![/\w-])OFFLINE(?![/\w-])/g, 'chưa mở trực tuyến')
    .replace(/(?<![/\w-])ONLINE(?![/\w-])/g, 'đang mở trực tuyến')
    .replace(/(?<![/\w-])AVAILABLE(?![/\w-])/g, 'sẵn sàng phục vụ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:)])/g, '$1')
    .trim();
}

function dedupeMissingData(items: MissingDataItem[]): MissingDataItem[] {
  const seen = new Set<string>();
  const result: MissingDataItem[] = [];
  for (const item of items) {
    const key = `${item.reasonCode}|${item.category ?? ''}|${item.area ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      reasonCode: item.reasonCode,
      reason: item.reason,
      ...(item.category ? { category: item.category } : {}),
      ...(item.area ? { area: item.area } : {}),
    });
  }
  return result;
}

function buildFallbackAnswer(
  itinerary: ItineraryDay[],
  references: AiReferenceItem[],
  missingData: MissingDataItem[],
): string {
  const sections: string[] = [];

  if (itinerary.length > 0) {
    sections.push(
      'Dưới đây là lịch trình gợi ý tổng hợp từ dữ liệu công khai trên LOCA:',
    );
    for (const day of itinerary) {
      const stopNames = day.stops
        .map((s) => `${s.name} (${s.period})`)
        .join(', ');
      sections.push(`- **${day.title}**: ${stopNames}`);
    }
  } else if (references.length > 0) {
    sections.push(
      'Mình đã tìm thấy một số địa điểm và dịch vụ công khai trên LOCA phù hợp với yêu cầu của bạn:',
    );
    for (const ref of references.slice(0, 6)) {
      const statusSuffix =
        ref.entityType === 'service' && ref.currentlyOnline === false
          ? ' (hiện chưa mở trực tuyến — cần kiểm tra giờ phục vụ thực tế)'
          : '';
      sections.push(`- **${ref.name}**${statusSuffix}`);
    }
  } else {
    sections.push(
      'Hiện chưa tìm thấy điểm du lịch hoặc dịch vụ công khai phù hợp trên hệ thống LOCA cho truy vấn này.',
    );
  }

  if (missingData.length > 0) {
    sections.push('');
    sections.push('**Hạng mục hiện chưa có dữ liệu trên LOCA:**');
    for (const gap of missingData) {
      sections.push(`- ${gap.reason}`);
    }
  }

  return sections.join('\n');
}

function normalizeForMentionMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function verifyGrounding(params: {
  rawAnswer: string;
  ctx: AiToolExecutionContext;
  userMessage?: string;
}): { answer: string; structured: AiStructuredPayload } {
  const { rawAnswer, ctx, userMessage = '' } = params;

  const verifiedItinerary: ItineraryDay[] = [];
  const referencedKeysInOrder: string[] = [];
  const seenKeys = new Set<string>();

  if (Array.isArray(ctx.proposedItinerary)) {
    for (const day of ctx.proposedItinerary) {
      const verifiedStops: ItineraryStop[] = [];
      for (const stop of day.stops) {
        const key = `${stop.entityType}:${stop.entityId}`;
        const grounded = ctx.evidenceRegistry.get(key);
        if (!grounded) {
          continue;
        }
        verifiedStops.push({
          period: stop.period,
          entityType: grounded.entityType,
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
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          referencedKeysInOrder.push(key);
        }
      }

      if (verifiedStops.length > 0) {
        verifiedItinerary.push({
          day: day.day,
          title: sanitizeUntrustedText(day.title, 160) || `Ngày ${day.day}`,
          stops: verifiedStops,
        });
      }
    }
  }

  for (const key of ctx.evidenceRegistry.keys()) {
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      referencedKeysInOrder.push(key);
    }
  }

  const references: AiReferenceItem[] = [];
  for (const key of referencedKeysInOrder) {
    if (references.length >= 24) break;
    const entity = ctx.evidenceRegistry.get(key);
    if (!entity) continue;
    references.push(toReferenceItem(entity));
  }

  const missingData = dedupeMissingData(ctx.missingData);

  const actions: AiMapAction[] = [];
  const refsWithCoords = references.filter((r) =>
    hasValidCoordinates(r.coordinates),
  );
  if (refsWithCoords.length > 0) {
    actions.push({
      type: 'focus_map',
      label: 'Xem toàn bộ gợi ý trên bản đồ',
      entityIds: refsWithCoords.map((r) => r.id),
    });
  }

  for (const ref of references.slice(0, 3)) {
    if (hasValidCoordinates(ref.coordinates)) {
      actions.push({
        type: 'navigate',
        label: `Chỉ đường tới ${ref.name}`,
        entityType: ref.entityType,
        entityId: ref.id,
        coordinates: ref.coordinates,
      });
    } else {
      actions.push({
        type: 'open_detail',
        label: `Xem chi tiết ${ref.name}`,
        entityType: ref.entityType,
        entityId: ref.id,
      });
    }
  }

  const primaryRef = references[0];
  if (primaryRef && hasValidCoordinates(primaryRef.coordinates)) {
    actions.push({
      type: 'open_detail',
      label: `Xem chi tiết ${primaryRef.name}`,
      entityType: primaryRef.entityType,
      entityId: primaryRef.id,
    });
  }

  const trimmedAnswer = normalizeVietnameseStatusTerms(rawAnswer.trim());
  let answer =
    trimmedAnswer.length > 0
      ? trimmedAnswer
      : buildFallbackAnswer(verifiedItinerary, references, missingData);

  if (detectOutOfScopeAnswerLeakage(answer)) {
    const hasGroundedData =
      verifiedItinerary.length > 0 || references.length > 0;
    answer = hasGroundedData
      ? `Mình chỉ hỗ trợ khám phá địa điểm du lịch, dịch vụ địa phương và lập lịch trình trên LOCA nên xin phép không giải thích nội dung ngoài phạm vi.\n\n${buildFallbackAnswer(verifiedItinerary, references, missingData)}`
      : OUT_OF_SCOPE_REFUSAL_MESSAGE;
  }

  const answerChanged =
    rawAnswer.trim().length > 0 && answer !== rawAnswer.trim();

  const tourDraft: ProposedTourDraft | undefined =
    verifiedItinerary.length > 0
      ? {
          title:
            sanitizeUntrustedText(ctx.proposedTourDraft?.title ?? '', 160) ||
            verifiedItinerary[0]?.title ||
            (verifiedItinerary.length > 1
              ? `Chuyến tham quan ${verifiedItinerary.length} ngày`
              : 'Chuyến tham quan gợi ý'),
          description: ctx.proposedTourDraft?.description
            ? sanitizeUntrustedText(ctx.proposedTourDraft.description, 400) ||
              null
            : null,
          areaName: ctx.proposedTourDraft?.areaName
            ? sanitizeUntrustedText(ctx.proposedTourDraft.areaName, 120) || null
            : null,
          days: verifiedItinerary,
          requiresConfirmation:
            ctx.proposedTourDraft?.requiresConfirmation ?? true,
          ...(ctx.proposedTourDraft?.savedTourId
            ? { savedTourId: ctx.proposedTourDraft.savedTourId }
            : {}),
        }
      : undefined;

  const appliedConstraints = formatTripPlanConfigSummary(ctx.tripPlanConfig);

  const isNegativeNoMatchAnswer =
    missingData.length > 0 &&
    verifiedItinerary.length === 0 &&
    /(chưa có|không có|chưa ghi nhận|không tìm thấy)\s+(dữ liệu|dịch vụ|quán|địa điểm|thợ)/i.test(
      answer,
    );

  // When there is no itinerary and the LLM produced a real answer, only attach
  // references that the LLM actually mentioned in its response (or deeply inspected).
  // This prevents dumping unmentioned search-tool candidates (like "Giao hộ 24h"
  // or fruit stalls) when the LLM concluded nothing matched!
  let finalReferences = references;
  if (isNegativeNoMatchAnswer) {
    finalReferences = [];
  } else if (
    verifiedItinerary.length === 0 &&
    ctx.presentedRecommendations !== null
  ) {
    const refByKey = new Map<string, AiReferenceItem>();
    for (const ref of references) {
      refByKey.set(`${ref.entityType}:${ref.id}`, ref);
    }
    const curated: AiReferenceItem[] = [];
    for (const item of ctx.presentedRecommendations) {
      const matched = refByKey.get(`${item.entityType}:${item.id}`);
      if (matched) curated.push(matched);
    }
    finalReferences = curated;
  } else if (verifiedItinerary.length === 0 && rawAnswer.trim().length > 0) {
    const normalizedAnswer = normalizeForMentionMatch(answer);
    const exclusionPrefixRe =
      /(?:^|[\s,.;:(])(?:ngoài|ngoại trừ|trừ|loại trừ|bỏ qua|không tính|không bao gồm|không lấy|thay vì|khác với|khác)\s+$/i;
    const hasPositiveMention = (normalizedName: string): boolean => {
      if (normalizedName.length < 2) return false;
      let searchFrom = 0;
      while (searchFrom < normalizedAnswer.length) {
        const idx = normalizedAnswer.indexOf(normalizedName, searchFrom);
        if (idx < 0) return false;
        const prefix = normalizedAnswer.slice(Math.max(0, idx - 24), idx);
        if (!exclusionPrefixRe.test(prefix)) {
          return true;
        }
        searchFrom = idx + normalizedName.length;
      }
      return false;
    };
    finalReferences = references.filter((ref) => {
      if (ctx.inspectedEntities.has(`${ref.entityType}:${ref.id}`)) {
        return true;
      }
      return hasPositiveMention(normalizeForMentionMatch(ref.name));
    });
  }

  const finalActions: AiMapAction[] = [];
  const finalRefsWithCoords = finalReferences.filter((r) =>
    hasValidCoordinates(r.coordinates),
  );
  if (finalRefsWithCoords.length > 0) {
    finalActions.push({
      type: 'focus_map',
      label: 'Xem toàn bộ gợi ý trên bản đồ',
      entityIds: finalRefsWithCoords.map((r) => r.id),
    });
  }
  for (const ref of finalReferences.slice(0, 3)) {
    if (hasValidCoordinates(ref.coordinates)) {
      finalActions.push({
        type: 'navigate',
        label: `Chỉ đường tới ${ref.name}`,
        entityType: ref.entityType,
        entityId: ref.id,
        coordinates: ref.coordinates,
      });
    } else {
      finalActions.push({
        type: 'open_detail',
        label: `Xem chi tiết ${ref.name}`,
        entityType: ref.entityType,
        entityId: ref.id,
      });
    }
  }
  const finalPrimaryRef = finalReferences[0];
  if (finalPrimaryRef && hasValidCoordinates(finalPrimaryRef.coordinates)) {
    finalActions.push({
      type: 'open_detail',
      label: `Xem chi tiết ${finalPrimaryRef.name}`,
      entityType: finalPrimaryRef.entityType,
      entityId: finalPrimaryRef.id,
    });
  }
  const routeServiceRef = finalReferences.find(
    (r) => r.entityType === 'service' && r.hasRoute === true,
  );
  const userAskedToViewRoute =
    /(?:xem\s+(?:tuyến|lộ\s*trình|trạm|đường\s*đi)|hiện\s+(?:tuyến|lộ\s*trình|trạm)|vẽ\s+(?:tuyến|lộ\s*trình|đường)|show\s+(?:tuyến|lộ\s*trình|trạm|route)|mở\s+(?:tuyến|lộ\s*trình)|đi\s+(?:qua\s+đâu|đâu|những\s+trạm|tới\s+đâu)|các\s+trạm\s+dừng|lộ\s*trình\s+(?:đi|của))/i.test(
      userMessage ?? '',
    );
  if (routeServiceRef && userAskedToViewRoute) {
    finalActions.unshift({
      type: 'show_service_route',
      label: `Hiển thị tuyến ${routeServiceRef.name}`,
      serviceId: routeServiceRef.id,
    });
  }

  const followUpSuggestions: string[] = [];
  if (missingData.length > 0 && verifiedItinerary.length === 0) {
    const candidateRadii: number[] = [];
    if (typeof ctx.radarRadiusKm === 'number' && ctx.radarRadiusKm > 0) {
      candidateRadii.push(ctx.radarRadiusKm);
    }
    if (typeof ctx.tripPlanConfig?.tourism?.maxDistanceKm === 'number') {
      candidateRadii.push(ctx.tripPlanConfig.tourism.maxDistanceKm);
    }
    for (const s of ctx.tripPlanConfig?.services ?? []) {
      if (typeof s.maxDistanceKm === 'number') {
        candidateRadii.push(s.maxDistanceKm);
      }
    }
    const searchedRadius =
      candidateRadii.length > 0 ? Math.max(...candidateRadii) : 5;
    const expandedKm =
      searchedRadius < 5
        ? 10
        : searchedRadius < 15
          ? 25
          : searchedRadius < 30
            ? 50
            : null;
    if (expandedKm !== null) {
      followUpSuggestions.push(
        `Mở rộng phạm vi tìm kiếm lên ${expandedKm} km quanh đây`,
      );
    }
    if (ctx.currentProvince && !ctx.tripPlanConfig?.targetArea) {
      followUpSuggestions.push(
        `Tìm rộng hơn trong toàn ${ctx.currentProvince}`,
      );
    }
    if (finalReferences.length === 0) {
      followUpSuggestions.push(
        'Xem các quán ăn hoặc điểm tham quan hiện có quanh đây',
      );
    }
  }

  let focusedEntity: FocusedEntityDetail | undefined;
  if (verifiedItinerary.length === 0 && ctx.inspectedEntities.size === 1) {
    const candidate = [...ctx.inspectedEntities.values()][0];
    if (
      candidate &&
      ((Array.isArray(candidate.menu) && candidate.menu.length > 0) ||
        Boolean(candidate.reviews))
    ) {
      focusedEntity = candidate;
    }
  }

  const userExplicitlyRequestedPublicDraft =
    /(yêu cầu công khai|soạn yêu cầu|tạo yêu cầu|phát yêu cầu|đăng yêu cầu|gửi yêu cầu công khai)/i.test(
      userMessage,
    );

  // If AI produced a publicRequestDraft WHILE also returning service references,
  // and the user did NOT explicitly ask to create a public request, demote the
  // full form card into a 1-tap follow-up suggestion chip so the user stays in control.
  let publicRequestDraft = ctx.proposedPublicRequestDraft ?? undefined;
  if (
    publicRequestDraft &&
    !userExplicitlyRequestedPublicDraft &&
    finalReferences.length > 0
  ) {
    const chipLabel = `Soạn yêu cầu công khai (${publicRequestDraft.categoryName})`;
    if (!followUpSuggestions.includes(chipLabel)) {
      followUpSuggestions.unshift(chipLabel);
    }
    publicRequestDraft = undefined;
  }

  return {
    answer,
    structured: {
      itinerary: verifiedItinerary,
      references: finalReferences,
      missingData,
      actions: finalActions,
      ...(tourDraft ? { tourDraft } : {}),
      ...(publicRequestDraft ? { publicRequestDraft } : {}),
      ...(focusedEntity ? { focusedEntity } : {}),
      ...(appliedConstraints.length > 0 ? { appliedConstraints } : {}),
      ...(followUpSuggestions.length > 0 ? { followUpSuggestions } : {}),
      ...(answerChanged ? { verifiedAnswer: answer } : {}),
    },
  };
}
