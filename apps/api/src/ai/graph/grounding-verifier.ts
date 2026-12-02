import type { AiProviderId } from '../ai.config.js';
import {
  type AiToolExecutionContext,
  type GroundedEntity,
  type ItineraryDay,
  type ItineraryStop,
  type MissingDataItem,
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
    };

export interface AiStructuredPayload {
  itinerary: ItineraryDay[];
  references: AiReferenceItem[];
  missingData: MissingDataItem[];
  actions: AiMapAction[];
  tourDraft?: ProposedTourDraft;
  appliedConstraints?: string[];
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
    sourceLabel: entity.sourceLabel,
  };
  if (entity.entityType === 'service') {
    base.categorySlug = entity.categorySlugOrCode;
    if (entity.currentlyOnline !== undefined) {
      base.currentlyOnline = entity.currentlyOnline;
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

export function verifyGrounding(params: {
  rawAnswer: string;
  ctx: AiToolExecutionContext;
}): { answer: string; structured: AiStructuredPayload } {
  const { rawAnswer, ctx } = params;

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

  return {
    answer,
    structured: {
      itinerary: verifiedItinerary,
      references,
      missingData,
      actions,
      ...(tourDraft ? { tourDraft } : {}),
      ...(appliedConstraints.length > 0 ? { appliedConstraints } : {}),
      ...(answerChanged ? { verifiedAnswer: answer } : {}),
    },
  };
}
