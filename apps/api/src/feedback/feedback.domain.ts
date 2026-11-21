import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
export type SourceKind = 'REQUEST' | 'CONNECTION';
export interface FeedbackSource {
  sourceKind: SourceKind;
  sourceId: string;
  serviceId: string | null;
  serviceName: string;
  customerId: string;
  providerId: string | null;
  status: string;
  categorySlug?: string | null;
  completed: boolean;
}
export function object(value: unknown, fields: string[]): Record<string, any> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !fields.includes(k))
  )
    throw new BadRequestException('Dữ liệu không hợp lệ');
  return value as Record<string, any>;
}
export function sourceKind(value: unknown): SourceKind {
  if (value !== 'REQUEST' && value !== 'CONNECTION')
    throw new BadRequestException('Loại phiên không hợp lệ');
  return value;
}
export function requireReviewer(s: FeedbackSource, actor: string) {
  if (s.customerId !== actor || s.providerId === actor)
    throw new ForbiddenException(
      'Chỉ khách thực sự tham gia phiên được đánh giá',
    );
  if (!s.completed || !s.serviceId || !s.providerId)
    throw new ConflictException(
      'Chỉ đánh giá sau khi hai bên đã xác nhận hoàn tất',
    );
}
export function reviewInput(value: unknown) {
  const b = object(value, ['sourceKind', 'sourceId', 'serviceId', 'rating', 'comment', 'media']);
  if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5)
    throw new BadRequestException('Điểm đánh giá phải là số nguyên từ 1 đến 5');
  const comment = b.comment ?? '';
  if (typeof comment !== 'string' || comment.length > 2000)
    throw new BadRequestException('Nhận xét tối đa 2000 ký tự');
  const content = {
    rating: b.rating as number,
    comment: comment.trim(),
    media: b.media,
  };
  if ('serviceId' in b) {
    if ('sourceId' in b || 'sourceKind' in b)
      throw new BadRequestException('Chọn một dịch vụ hoặc một phiên để đánh giá');
    return { ...content, sourceKind: 'SERVICE' as const, sourceId: b.serviceId as string };
  }
  // Keep the legacy field order for the persisted idempotency payload hash.
  return {
    sourceId: b.sourceId as string,
    rating: content.rating,
    sourceKind: sourceKind(b.sourceKind),
    comment: content.comment,
    media: content.media,
  };
}
export const reportReasons = [
  'SERVICE_QUALITY',
  'NO_SHOW',
  'MISLEADING_INFORMATION',
  'INAPPROPRIATE_BEHAVIOR',
  'SAFETY',
  'OTHER',
];
