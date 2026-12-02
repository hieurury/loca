import { stripVietnameseDiacritics } from '../tools/lexical-search.util.js';

export type ScopeAnchor =
  | 'user_location'
  | 'current_province'
  | 'target_area'
  | 'any';

export type AiSequencePreference =
  | 'play_then_eat'
  | 'eat_then_play'
  | 'balanced';

export type OverallAreaScope =
  | 'around_me'
  | 'current_province'
  | 'other_province'
  | 'mixed'
  | 'any';

export interface ScopedEntityConstraint {
  anchor: ScopeAnchor;
  areaName?: string | null;
  maxDistanceKm?: number | null;
  categorySlugOrCode?: string | null;
  minCount?: number | null;
  mode?: 'planning' | 'realtime' | null;
}

export interface LlmTripPlanConfig {
  daysCount?: number | null;
  sequencePreference: AiSequencePreference;
  preferences: string[];
  tourism?: ScopedEntityConstraint | null;
  services: ScopedEntityConstraint[];
  overallAreaScope: OverallAreaScope;
  targetArea?: string | null;
  currentProvince?: string | null;
}

const KNOWN_AREA_NAMES: Array<{ plain: string; display: string }> = [
  'Cần Thơ',
  'An Giang',
  'Tri Tôn',
  'Châu Đốc',
  'Long Xuyên',
  'Tịnh Biên',
  'Thoại Sơn',
  'Kiên Giang',
  'Rạch Giá',
  'Hà Tiên',
  'Phú Quốc',
  'Đồng Tháp',
  'Cao Lãnh',
  'Sa Đéc',
  'Vĩnh Long',
  'Hậu Giang',
  'Vị Thanh',
  'Sóc Trăng',
  'Bạc Liêu',
  'Cà Mau',
  'Trà Vinh',
  'Bến Tre',
  'Tiền Giang',
  'Mỹ Tho',
  'Long An',
  'Tân An',
  'Tây Ninh',
  'Bình Dương',
  'Đồng Nai',
  'Biên Hòa',
  'Bà Rịa - Vũng Tàu',
  'Vũng Tàu',
  'Hồ Chí Minh',
  'Sài Gòn',
  'Đà Lạt',
  'Lâm Đồng',
  'Nha Trang',
  'Khánh Hòa',
  'Phan Thiết',
  'Mũi Né',
  'Bình Thuận',
  'Đà Nẵng',
  'Hội An',
  'Quảng Nam',
  'Huế',
  'Thừa Thiên Huế',
  'Hà Nội',
  'Hải Phòng',
  'Quảng Ninh',
  'Hạ Long',
  'Ninh Bình',
  'Sa Pa',
  'Lào Cai',
  'Quy Nhơn',
  'Bình Định',
  'Phú Yên',
  'Tuy Hòa',
  'Đắk Lắk',
  'Buôn Ma Thuột',
  'Gia Lai',
  'Pleiku',
  'Côn Đảo',
  'Ninh Kiều',
  'Bình Thủy',
  'Cái Răng',
  'Phong Điền',
].map((display) => ({
  plain: stripVietnameseDiacritics(display),
  display,
}));

const SERVICE_LABEL_VI: Record<string, string> = {
  'an-uong': 'Ăn uống',
  'di-chuyen': 'Di chuyển',
  'van-tai': 'Vận chuyển',
  'sua-chua-cuu-ho': 'Sửa chữa & Cứu hộ',
};

function cleanTextField(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

export function clampDistanceKm(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  const clamped = Math.max(0.1, Math.min(100, raw));
  return Math.round(clamped * 100) / 100;
}

export function formatDistanceViLabel(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
}

export function needsCurrentProvinceHint(message: string): boolean {
  const plain = stripVietnameseDiacritics(String(message ?? ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return false;
  return /(?:^|\W)(?:trong\s+tinh\s+nay|tinh\s+hien\s+tai|thanh\s+pho\s+nay|tp\.?\s+nay|noi\s+tinh|o\s+tinh\s+nay|tai\s+tinh\s+nay|tinh\s+khac|sang\s+tinh\s+khac|qua\s+tinh\s+khac|ngoai\s+tinh|thanh\s+pho\s+khac)(?:$|\W)/i.test(
    plain,
  );
}

export function extractProvinceFromAddress(
  address?: string | null,
  compound?: { province?: unknown } | null,
): string | null {
  const fromCompound = cleanTextField(compound?.province, 120);
  if (fromCompound) return fromCompound;
  const text = cleanTextField(address, 250);
  if (!text) return null;
  const plainText = stripVietnameseDiacritics(text);
  for (const area of KNOWN_AREA_NAMES) {
    const escaped = area.plain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|\\W)${escaped}(?:$|\\W)`, 'i').test(plainText)) {
      return area.display;
    }
  }
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^(việt nam|viet nam|vietnam)$/i.test(p));
  return parts.length > 0 ? parts[parts.length - 1]!.slice(0, 120) : null;
}

function normalizeScopedConstraint(
  raw: ScopedEntityConstraint | null | undefined,
  currentProvince: string | null,
  fallbackTargetArea: string | null,
): ScopedEntityConstraint | null {
  if (!raw || typeof raw !== 'object') return null;
  const anchor: ScopeAnchor =
    raw.anchor === 'user_location' ||
    raw.anchor === 'current_province' ||
    raw.anchor === 'target_area'
      ? raw.anchor
      : 'any';
  let areaName = cleanTextField(raw.areaName, 120);
  if (anchor === 'current_province' && !areaName && currentProvince) {
    areaName = currentProvince;
  } else if (anchor === 'target_area' && !areaName && fallbackTargetArea) {
    areaName = fallbackTargetArea;
  }
  const maxDistanceKm = clampDistanceKm(raw.maxDistanceKm);
  const rawCode = cleanTextField(raw.categorySlugOrCode, 60);
  const categorySlugOrCode = rawCode ? rawCode.toLowerCase() : null;
  const minCount =
    typeof raw.minCount === 'number' &&
    Number.isFinite(raw.minCount) &&
    raw.minCount >= 1
      ? Math.min(20, Math.round(raw.minCount))
      : null;
  const mode =
    raw.mode === 'realtime'
      ? 'realtime'
      : raw.mode === 'planning'
        ? 'planning'
        : null;

  if (
    anchor === 'any' &&
    !areaName &&
    maxDistanceKm === null &&
    !categorySlugOrCode &&
    minCount === null &&
    !mode
  ) {
    return null;
  }

  return {
    anchor,
    areaName,
    maxDistanceKm,
    categorySlugOrCode,
    minCount,
    mode,
  };
}

export function normalizeTripPlanConfig(
  raw: Partial<LlmTripPlanConfig> & Record<string, any>,
  resolvedCurrentProvince?: string | null,
): LlmTripPlanConfig {
  const currentProvince =
    cleanTextField(raw.currentProvince, 120) ??
    cleanTextField(resolvedCurrentProvince, 120) ??
    null;
  const targetArea = cleanTextField(raw.targetArea, 120);
  const daysCount =
    typeof raw.daysCount === 'number' &&
    Number.isFinite(raw.daysCount) &&
    raw.daysCount >= 1
      ? Math.min(14, Math.round(raw.daysCount))
      : null;

  const sequencePreference: AiSequencePreference =
    raw.sequencePreference === 'play_then_eat' ||
    raw.sequencePreference === 'eat_then_play'
      ? raw.sequencePreference
      : 'balanced';

  const overallAreaScope: OverallAreaScope =
    raw.overallAreaScope === 'around_me' ||
    raw.overallAreaScope === 'current_province' ||
    raw.overallAreaScope === 'other_province' ||
    raw.overallAreaScope === 'mixed'
      ? raw.overallAreaScope
      : 'any';

  const rawPrefs = Array.isArray(raw.preferences) ? raw.preferences : [];
  const preferences: string[] = [];
  const seenPrefs = new Set<string>();
  for (const item of rawPrefs) {
    const cleaned = cleanTextField(item, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seenPrefs.has(key)) continue;
    seenPrefs.add(key);
    preferences.push(cleaned);
    if (preferences.length >= 8) break;
  }

  const tourism = normalizeScopedConstraint(
    raw.tourism,
    currentProvince,
    targetArea,
  );

  const rawServices = Array.isArray(raw.services) ? raw.services : [];
  const services: ScopedEntityConstraint[] = [];
  for (const item of rawServices) {
    const normalized = normalizeScopedConstraint(
      item,
      currentProvince,
      targetArea,
    );
    if (!normalized) continue;
    services.push(normalized);
    if (services.length >= 8) break;
  }

  return {
    daysCount,
    sequencePreference,
    preferences,
    tourism,
    services,
    overallAreaScope,
    targetArea,
    currentProvince,
  };
}

export function findMatchingServiceConstraint(
  config: LlmTripPlanConfig | null | undefined,
  categorySlug?: string | null,
): ScopedEntityConstraint | null {
  const list = config?.services;
  if (!Array.isArray(list) || list.length === 0) return null;
  const req = categorySlug?.trim().toLowerCase() ?? '';
  if (req && req !== 'all') {
    const exact = list.find(
      (c) => (c.categorySlugOrCode ?? '').toLowerCase() === req,
    );
    if (exact) return exact;
  }
  const wildcard = list.find(
    (c) => !c.categorySlugOrCode || c.categorySlugOrCode === 'all',
  );
  return wildcard ?? null;
}

export function findMatchingServiceConstraintForEntity(
  config: LlmTripPlanConfig | null | undefined,
  entity: {
    categorySlugOrCode?: string | null;
    categoryName?: string | null;
    serviceTypeName?: string | null;
  },
): ScopedEntityConstraint | null {
  const list = config?.services;
  if (!Array.isArray(list) || list.length === 0) return null;

  const slug = (entity.categorySlugOrCode ?? '').trim().toLowerCase();
  if (slug) {
    const exact = list.find(
      (c) => (c.categorySlugOrCode ?? '').toLowerCase() === slug,
    );
    if (exact) return exact;
  }

  const textLabel = `${entity.categoryName ?? ''} ${entity.serviceTypeName ?? ''}`;
  const looksLikeFood =
    slug === 'an-uong' ||
    /ăn uống|ẩm thực|cà phê|cafe|coffee|trà sữa|bánh|quán ăn|nhà hàng|đặc sản|trái cây|nước uống|bún|phở|hủ tiếu/i.test(
      textLabel,
    );
  if (looksLikeFood) {
    const foodRule = list.find(
      (c) => (c.categorySlugOrCode ?? '').toLowerCase() === 'an-uong',
    );
    if (foodRule) return foodRule;
  }

  return (
    list.find((c) => !c.categorySlugOrCode || c.categorySlugOrCode === 'all') ??
    null
  );
}

function describeScopedConstraintVi(
  c: ScopedEntityConstraint,
  currentProvince: string | null | undefined,
  fallbackTargetArea: string | null | undefined,
): string | null {
  const distText =
    typeof c.maxDistanceKm === 'number' && Number.isFinite(c.maxDistanceKm)
      ? `≤ ${formatDistanceViLabel(c.maxDistanceKm)}`
      : '';
  const area =
    c.areaName ||
    (c.anchor === 'current_province' ? currentProvince : null) ||
    (c.anchor === 'target_area' ? fallbackTargetArea : null);

  if (c.anchor === 'user_location') {
    const core = distText ? `${distText} quanh bạn` : 'quanh vị trí bạn';
    return c.mode === 'realtime' ? `${core} (đang mở)` : core;
  }
  if (c.anchor === 'current_province') {
    const base = area ? `trong ${area}` : 'trong tỉnh hiện tại';
    return distText ? `${base} (${distText})` : base;
  }
  if (c.anchor === 'target_area') {
    if (area && distText) return `${distText} quanh ${area}`;
    if (area) return area;
    return distText || null;
  }
  if (distText) return distText;
  if (c.mode === 'realtime') return 'đang mở trực tuyến';
  return null;
}

export function formatTripPlanConfigSummary(
  config?: LlmTripPlanConfig | null,
): string[] {
  if (!config) return [];
  const badges: string[] = [];

  if (typeof config.daysCount === 'number' && config.daysCount >= 1) {
    badges.push(`${config.daysCount} ngày`);
  }

  let hasSpecificScope = false;

  if (config.tourism) {
    const desc = describeScopedConstraintVi(
      config.tourism,
      config.currentProvince,
      config.targetArea,
    );
    if (desc) {
      badges.push(`Tham quan: ${desc}`);
      hasSpecificScope = true;
    }
  }

  for (const svc of config.services) {
    const slug = (svc.categorySlugOrCode ?? '').toLowerCase();
    const subject = SERVICE_LABEL_VI[slug] ?? 'Dịch vụ';
    const desc = describeScopedConstraintVi(
      svc,
      config.currentProvince,
      config.targetArea,
    );
    if (desc) {
      badges.push(`${subject}: ${desc}`);
      hasSpecificScope = true;
    } else if (svc.minCount && svc.minCount >= 1) {
      badges.push(`${subject}: tối thiểu ${svc.minCount}`);
      hasSpecificScope = true;
    }
  }

  if (!hasSpecificScope) {
    if (config.overallAreaScope === 'around_me') {
      badges.push('Phạm vi: Quanh vị trí bạn');
    } else if (config.overallAreaScope === 'current_province') {
      badges.push(
        config.currentProvince
          ? `Trong tỉnh: ${config.currentProvince}`
          : 'Phạm vi: Trong tỉnh hiện tại',
      );
    } else if (config.overallAreaScope === 'other_province' && config.targetArea) {
      badges.push(`Khu vực: ${config.targetArea}`);
    }
  }

  if (config.sequencePreference === 'play_then_eat') {
    badges.push('Thứ tự: Đi chơi trước, ăn sau');
  } else if (config.sequencePreference === 'eat_then_play') {
    badges.push('Thứ tự: Ăn trước, chơi sau');
  }

  if (config.preferences.length > 0) {
    badges.push(`Ưu tiên: ${config.preferences.slice(0, 2).join(', ')}`);
  }

  return [...new Set(badges)];
}
