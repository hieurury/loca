import { createHash } from 'node:crypto';
import { sanitizeUntrustedText } from '../tools/index.js';

export interface TourismRagRow {
  id: string;
  name?: string | null;
  alternative_names?: unknown;
  address?: string | null;
  administrative_area?: unknown;
  summary?: string | null;
  description?: string | null;
  visit_notes?: string | null;
  opening_hours?: unknown;
  admission?: unknown;
  operation_status?: string | null;
  categories?: Array<{ code?: string | null; name?: string | null }> | null;
  lat?: number | null;
  lng?: number | null;
}

export interface ServiceRagRow {
  id: string;
  name?: string | null;
  description?: string | null;
  address?: string | null;
  locationType?: string | null;
  categorySlug?: string | null;
  categoryName?: string | null;
  serviceTypeSlug?: string | null;
  serviceTypeName?: string | null;
  connectionDetails?: Record<string, unknown> | null;
  lat?: number | null;
  lng?: number | null;
}

export interface PublicReviewExcerpt {
  rating?: number | null;
  comment?: string | null;
  hidden?: boolean | null;
}

export interface BuiltRagDocument {
  sourceType: 'tourism' | 'service';
  sourceId: string;
  contentText: string;
  contentHash: string;
  categoryKey: string | null;
  location: { lat: number; lng: number } | null;
}

export function computeContentHash(contentText: string): string {
  return createHash('sha256').update(contentText, 'utf8').digest('hex');
}

export function normalizeVector(vec: readonly number[]): number[] {
  if (!Array.isArray(vec) || vec.length === 0) {
    throw new Error('Vector embedding trống hoặc không hợp lệ.');
  }
  let sumSq = 0;
  const validated = Array.from({ length: vec.length }, () => 0);
  for (let i = 0; i < vec.length; i += 1) {
    const val = Number(vec[i]);
    if (!Number.isFinite(val)) {
      throw new Error('Vector embedding chứa giá trị không hữu hạn.');
    }
    validated[i] = val;
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) {
    return validated;
  }
  for (let i = 0; i < validated.length; i += 1) {
    validated[i] = validated[i]! / norm;
  }
  return validated;
}

export function formatPgVectorLiteral(vec: readonly number[]): string {
  if (!Array.isArray(vec) || vec.length === 0) {
    throw new Error('Vector rỗng không thể định dạng pgvector.');
  }
  const parts = Array.from({ length: vec.length }, () => '');
  for (let i = 0; i < vec.length; i += 1) {
    const val = Number(vec[i]);
    if (!Number.isFinite(val)) {
      throw new Error('Vector chứa giá trị NaN hoặc Infinity.');
    }
    parts[i] = Number(val.toFixed(7)).toString();
  }
  return `[${parts.join(',')}]`;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i]!;
    const vb = b[i]!;
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function validLocation(
  lat: unknown,
  lng: unknown,
): { lat: number; lng: number } | null {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    return { lat, lng };
  }
  return null;
}

function flattenTextArray(raw: unknown, maxItems = 6): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw.slice(0, maxItems)) {
    const cleaned = sanitizeUntrustedText(item, 120);
    if (cleaned) out.push(cleaned);
  }
  return out;
}

function extractAdminAreaText(raw: unknown): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return '';
  const obj = raw as Record<string, unknown>;
  const parts = [obj.ward, obj.commune, obj.district, obj.province, obj.city]
    .map((v) => sanitizeUntrustedText(v, 80))
    .filter(Boolean);
  return parts.join(', ');
}

function formatAdmissionText(raw: unknown): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return '';
  const adm = raw as Record<string, unknown>;
  if (adm.isFree === true) return 'Miễn phí tham quan';
  const note = sanitizeUntrustedText(adm.note ?? adm.notes, 160);
  if (typeof adm.price === 'number' && Number.isFinite(adm.price)) {
    return `Giá vé khoảng ${adm.price} VND${note ? ` (${note})` : ''}`;
  }
  return note;
}

function formatOpeningHoursText(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return '';
  const slots = raw
    .slice(0, 4)
    .map((slot) => {
      if (!slot || typeof slot !== 'object') return '';
      const s = slot as Record<string, unknown>;
      const day = sanitizeUntrustedText(s.day ?? 'Hằng ngày', 30);
      const open = sanitizeUntrustedText(s.open ?? s.from, 20);
      const close = sanitizeUntrustedText(s.close ?? s.to, 20);
      if (open && close) return `${day}: ${open}-${close}`;
      return '';
    })
    .filter(Boolean);
  return slots.join('; ');
}

export function buildTourismRagDocument(row: TourismRagRow): BuiltRagDocument {
  const categories = Array.isArray(row.categories) ? row.categories : [];
  const categoryNames = categories
    .map((c) => sanitizeUntrustedText(c?.name ?? c?.code, 80))
    .filter(Boolean);
  const categoryKey =
    categories.find((c) => typeof c?.code === 'string' && c.code.trim())?.code?.trim() ??
    null;

  const altNames = flattenTextArray(row.alternative_names);
  const adminArea = extractAdminAreaText(row.administrative_area);
  const opening = formatOpeningHoursText(row.opening_hours);
  const admission = formatAdmissionText(row.admission);

  const lines: string[] = [
    `Loại: Địa điểm du lịch công khai`,
    `Tên: ${sanitizeUntrustedText(row.name, 200) || 'Địa điểm du lịch'}`,
  ];
  if (altNames.length > 0) {
    lines.push(`Tên gọi khác: ${altNames.join(', ')}`);
  }
  if (categoryNames.length > 0) {
    lines.push(`Phân loại: ${categoryNames.join(', ')}`);
  }
  const address = sanitizeUntrustedText(row.address, 260);
  if (address) lines.push(`Địa chỉ: ${address}`);
  if (adminArea) lines.push(`Khu vực: ${adminArea}`);
  const summary = sanitizeUntrustedText(row.summary, 400);
  if (summary) lines.push(`Tóm tắt: ${summary}`);
  const desc = sanitizeUntrustedText(row.description, 800);
  if (desc) lines.push(`Mô tả: ${desc}`);
  const notes = sanitizeUntrustedText(row.visit_notes, 320);
  if (notes) lines.push(`Lưu ý tham quan: ${notes}`);
  if (opening) lines.push(`Giờ mở cửa: ${opening}`);
  if (admission) lines.push(`Vé vào cổng: ${admission}`);
  if (row.operation_status) {
    lines.push(`Tình trạng vận hành: ${sanitizeUntrustedText(row.operation_status, 40)}`);
  }

  const contentText = lines.join('\n').slice(0, 3_600);
  return {
    sourceType: 'tourism',
    sourceId: row.id,
    contentText,
    contentHash: computeContentHash(contentText),
    categoryKey,
    location: validLocation(row.lat, row.lng),
  };
}

export function buildServiceRagDocument(
  row: ServiceRagRow,
  publicReviews: readonly PublicReviewExcerpt[] = [],
): BuiltRagDocument {
  const lines: string[] = [
    'Loại: Dịch vụ địa phương công khai',
    `Tên: ${sanitizeUntrustedText(row.name, 200) || 'Dịch vụ'}`,
  ];
  const catName = sanitizeUntrustedText(row.categoryName, 100);
  const typeName = sanitizeUntrustedText(row.serviceTypeName, 100);
  if (catName || typeName) {
    lines.push(`Danh mục: ${[catName, typeName].filter(Boolean).join(' - ')}`);
  }
  const address = sanitizeUntrustedText(row.address, 260);
  if (address) lines.push(`Địa chỉ: ${address}`);
  if (row.locationType) {
    lines.push(
      `Hình thức vị trí: ${row.locationType === 'mobile' ? 'Di động' : 'Cố định'}`,
    );
  }
  const desc = sanitizeUntrustedText(row.description, 800);
  if (desc) lines.push(`Mô tả: ${desc}`);

  const details =
    row.connectionDetails && typeof row.connectionDetails === 'object'
      ? row.connectionDetails
      : {};
  const highlights = sanitizeUntrustedText(details.highlights, 300);
  if (highlights) lines.push(`Điểm nổi bật: ${highlights}`);
  const hours = sanitizeUntrustedText(details.hours, 120);
  if (hours) lines.push(`Giờ phục vụ: ${hours}`);
  if (typeof details.priceFrom === 'number' || typeof details.priceTo === 'number') {
    const unit = sanitizeUntrustedText(details.priceUnit ?? 'VND', 30);
    const fromText =
      typeof details.priceFrom === 'number' && Number.isFinite(details.priceFrom)
        ? String(details.priceFrom)
        : '?';
    const toText =
      typeof details.priceTo === 'number' && Number.isFinite(details.priceTo)
        ? String(details.priceTo)
        : '?';
    lines.push(`Khoảng giá: ${fromText} - ${toText} ${unit}`);
  }
  if (Array.isArray(details.menu) && details.menu.length > 0) {
    const menuItems = details.menu
      .slice(0, 25)
      .map((m: unknown) => {
        if (!m || typeof m !== 'object') return '';
        const item = m as Record<string, unknown>;
        const mName = sanitizeUntrustedText(item.name, 80);
        if (!mName) return '';
        const pricePart =
          typeof item.price === 'number' && Number.isFinite(item.price)
            ? `${item.price}${item.unit ? `/${sanitizeUntrustedText(item.unit, 20)}` : ''}`
            : '';
        const notePart = sanitizeUntrustedText(
          item.description ?? item.note,
          90,
        );
        const extras = [pricePart, notePart].filter(Boolean).join(' - ');
        return extras ? `${mName} (${extras})` : mName;
      })
      .filter(Boolean);
    if (menuItems.length > 0) {
      lines.push(`Thực đơn: ${menuItems.join(', ')}`);
    }
  }
  const vehicle = sanitizeUntrustedText(details.vehicle, 120);
  if (vehicle) lines.push(`Phương tiện: ${vehicle}`);
  const serviceArea = sanitizeUntrustedText(details.serviceArea, 160);
  if (serviceArea) lines.push(`Phạm vi phục vụ: ${serviceArea}`);
  const notes = sanitizeUntrustedText(details.notes, 250);
  if (notes) lines.push(`Ghi chú: ${notes}`);

  // Enforce strict public review filter: never index hidden reviews.
  const visibleReviews = publicReviews
    .filter((r) => r && r.hidden !== true)
    .slice(0, 5);
  if (visibleReviews.length > 0) {
    const snippets = visibleReviews
      .map((r) => {
        const rating =
          typeof r.rating === 'number' && Number.isFinite(r.rating)
            ? `${r.rating} sao`
            : '';
        const comment = sanitizeUntrustedText(r.comment, 180);
        return [rating, comment].filter(Boolean).join(': ');
      })
      .filter(Boolean);
    if (snippets.length > 0) {
      lines.push(`Đánh giá công khai: ${snippets.join(' | ')}`);
    }
  }

  const contentText = lines.join('\n').slice(0, 3_600);
  return {
    sourceType: 'service',
    sourceId: row.id,
    contentText,
    contentHash: computeContentHash(contentText),
    categoryKey: row.categorySlug?.trim() || null,
    location: validLocation(row.lat, row.lng),
  };
}
