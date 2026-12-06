import { BadRequestException } from '@nestjs/common';
export type Obj = Record<string, unknown>;
export const invalid = (message: string): never => {
  throw new BadRequestException(message);
};
export function object(
  v: unknown,
  allowed: readonly string[],
  label = 'Dữ liệu',
): Obj {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    return invalid(`${label} phải là object`);
  const o = structuredClone(v) as Obj;
  if (Object.keys(o).some((k) => !allowed.includes(k)))
    return invalid(`${label} chứa trường không hỗ trợ`);
  return o;
}
export function text(v: unknown, label: string, max = 2000): string {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max)
    return invalid(`${label} không hợp lệ`);
  return v.trim();
}
export function uuid(v: unknown): string {
  const s = text(v, 'ID', 36);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  )
    return invalid('ID không hợp lệ');
  return s;
}
function list(v: unknown, label: string, max = 100): unknown[] {
  if (!Array.isArray(v) || v.length > max)
    return invalid(`${label} phải là mảng tối đa ${max} phần tử`);
  return v;
}
function choice(v: unknown, values: readonly string[], label: string): string {
  if (typeof v !== 'string' || !values.includes(v))
    return invalid(`${label} không hợp lệ`);
  return v;
}
function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') return invalid('Cần giá trị boolean');
  return v;
}
export function timestamp(v: unknown): string {
  const s = text(v, 'Thời điểm đối chiếu', 40);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s) ||
    Number.isNaN(Date.parse(s)) ||
    new Date(s).toISOString() !== s
  )
    return invalid('Thời điểm phải ở dạng UTC ISO với milliseconds');
  return s;
}
function url(v: unknown): string {
  const s = text(v, 'URL', 2048);
  try {
    const u = new URL(s);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password)
      return invalid('URL không hợp lệ');
  } catch {
    return invalid('URL không hợp lệ');
  }
  return s;
}
function coords(v: unknown): number[] {
  if (
    !Array.isArray(v) ||
    v.length !== 2 ||
    !v.every((n) => typeof n === 'number' && Number.isFinite(n)) ||
    Math.abs(v[0]) > 180 ||
    Math.abs(v[1]) > 90
  )
    return invalid('Tọa độ cần [kinh độ, vĩ độ] hợp lệ');
  return v as number[];
}
export function geometry(v: unknown, boundary = false): Obj | null {
  if (v === null) return null;
  const g = object(v, ['type', 'coordinates'], 'GeoJSON geometry');
  if (!boundary) {
    if (g.type !== 'Point') return invalid('Cần GeoJSON Point');
    return { type: 'Point', coordinates: coords(g.coordinates) };
  }
  if (!['Polygon', 'MultiPolygon'].includes(String(g.type)))
    return invalid('Ranh giới cần Polygon hoặc MultiPolygon');
  let count = 0;
  const ring = (v: unknown) => {
    const a = list(v, 'Vòng ranh giới', 5000).map((p) => {
      if (++count > 10000) return invalid('Ranh giới quá lớn');
      return coords(p);
    });
    if (a.length < 4 || a[0]![0] !== a.at(-1)![0] || a[0]![1] !== a.at(-1)![1])
      return invalid('Vòng ranh giới phải khép kín');
    return a;
  };
  const polygon = (v: unknown) => {
    const a = list(v, 'Polygon', 100).map(ring);
    if (!a.length) return invalid('Polygon rỗng');
    return a;
  };
  const coordinates =
    g.type === 'Polygon'
      ? polygon(g.coordinates)
      : list(g.coordinates, 'MultiPolygon', 100).map(polygon);
  if (!coordinates.length) return invalid('Ranh giới rỗng');
  return { type: g.type, coordinates };
}
function date(v: unknown): string {
  const s = text(v, 'Ngày', 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    return invalid('Ngày không hợp lệ');
  return s;
}
function optionalString(o: Obj, k: string, max = 2000) {
  if (o[k] !== undefined && o[k] !== null) o[k] = text(o[k], k, max);
}
export const PROFILE_FIELDS = [
  'name',
  'alternative_names',
  'location',
  'boundary',
  'entrance_location',
  'address_original',
  'address',
  'administrative_area',
  'summary',
  'description',
  'opening_hours',
  'admission',
  'phone',
  'email',
  'website',
  'visit_notes',
  'operation_status',
  'recognition',
  'verification',
] as const;
export function profile(v: unknown, actor: string): Obj {
  const o = object(v, PROFILE_FIELDS, 'Profile');
  o.name = text(o.name, 'Tên', 255);
  o.operation_status = choice(
    o.operation_status ?? 'UNKNOWN',
    ['UNKNOWN', 'OPEN', 'TEMPORARILY_CLOSED', 'CLOSED'],
    'Hoạt động',
  );
  for (const k of ['location', 'boundary', 'entrance_location'])
    o[k] = geometry(o[k] ?? null, k === 'boundary');
  o.alternative_names = list(o.alternative_names ?? [], 'Tên khác', 30).map(
    (n) => text(n, 'Tên khác', 255),
  );
  for (const k of [
    'address_original',
    'address',
    'summary',
    'description',
    'phone',
    'email',
    'visit_notes',
  ])
    optionalString(
      o,
      k,
      k === 'description' ? 30000 : k === 'phone' ? 50 : 4000,
    );
  if (o.email != null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(o.email)))
    return invalid('Email không hợp lệ');
  if (o.website != null) o.website = url(o.website);
  if (o.administrative_area != null) {
    const a = object(o.administrative_area, [
      'country_code',
      'units',
      'reference_version',
    ]);
    a.country_code = text(a.country_code, 'Mã quốc gia', 2);
    if (!/^[A-Z]{2}$/.test(String(a.country_code)))
      return invalid('Mã quốc gia không hợp lệ');
    optionalString(a, 'reference_version', 100);
    a.units = list(a.units, 'Đơn vị hành chính', 10).map((v) => {
      const u = object(v, ['level', 'code', 'name']);
      u.level = text(u.level, 'Cấp', 50);
      u.name = text(u.name, 'Tên đơn vị', 255);
      optionalString(u, 'code', 100);
      return u;
    });
    o.administrative_area = a;
  }
  o.opening_hours = list(o.opening_hours ?? [], 'Lịch', 100).map((v) => {
    const h = object(v, [
      'timezone',
      'weekdays',
      'opens_at',
      'closes_at',
      'is_closed',
      'valid_from',
      'valid_to',
      'note',
    ]);
    h.timezone = text(h.timezone, 'Múi giờ', 100);
    try {
      new Intl.DateTimeFormat('en', { timeZone: String(h.timezone) });
    } catch {
      return invalid('Múi giờ không hợp lệ');
    }
    h.weekdays = list(h.weekdays, 'Ngày trong tuần', 7);
    if (
      !(h.weekdays as unknown[]).length ||
      !(h.weekdays as unknown[]).every(
        (n) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 7,
      ) ||
      new Set(h.weekdays as unknown[]).size !== (h.weekdays as unknown[]).length
    )
      return invalid('Ngày trong tuần không hợp lệ');
    h.is_closed = bool(h.is_closed);
    for (const k of ['opens_at', 'closes_at']) {
      if (
        h[k] != null &&
        (typeof h[k] !== 'string' ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(h[k] as string))
      )
        return invalid('Giờ không hợp lệ');
      if (!h.is_closed && h[k] == null) return invalid('Thiếu giờ mở/đóng');
    }
    for (const k of ['valid_from', 'valid_to'])
      if (h[k] != null) h[k] = date(h[k]);
    if (h.valid_from && h.valid_to && String(h.valid_from) > String(h.valid_to))
      return invalid('Khoảng ngày không hợp lệ');
    optionalString(h, 'note');
    return h;
  });
  if (o.admission != null) {
    const a = object(o.admission, [
      'kind',
      'minimum_amount',
      'maximum_amount',
      'currency',
      'note',
      'verified_at',
    ]);
    a.kind = choice(a.kind, ['UNKNOWN', 'FREE', 'PAID'], 'Loại vé');
    for (const k of ['minimum_amount', 'maximum_amount'])
      if (
        a[k] != null &&
        (typeof a[k] !== 'number' || !Number.isFinite(a[k]) || Number(a[k]) < 0)
      )
        return invalid('Giá không hợp lệ');
    if (
      a.minimum_amount != null &&
      a.maximum_amount != null &&
      Number(a.minimum_amount) > Number(a.maximum_amount)
    )
      return invalid('Khoảng giá không hợp lệ');
    if (
      a.kind === 'PAID' &&
      (typeof a.currency !== 'string' || !/^[A-Z]{3}$/.test(a.currency))
    )
      return invalid('Thiếu mã tiền tệ');
    if (
      a.kind === 'UNKNOWN' &&
      (a.minimum_amount != null || a.maximum_amount != null)
    )
      return invalid('Giá chưa biết không có số tiền');
    if (
      a.kind === 'FREE' &&
      [a.minimum_amount, a.maximum_amount].some((n) => n != null && n !== 0)
    )
      return invalid('Miễn phí không có giá lớn hơn 0');
    if (a.verified_at != null) a.verified_at = timestamp(a.verified_at);
    if (a.kind === 'FREE' && a.verified_at == null)
      return invalid('Miễn phí cần ngày xác minh');
    optionalString(a, 'note');
    o.admission = a;
  }
  o.recognition = list(o.recognition ?? [], 'Công nhận', 30).map((v) => {
    const a = object(v, ['title', 'authority', 'reference', 'issued_on']);
    for (const k of ['title', 'authority', 'reference']) a[k] = text(a[k], k);
    if (a.issued_on != null) a.issued_on = date(a.issued_on);
    return a;
  });
  o.verification = list(o.verification ?? [], 'Xác minh', 50).map((v) => {
    const a = object(v, [
      'field_name',
      'verified_by',
      'verified_at',
      'evidence_reference',
      'note',
    ]);
    a.field_name = choice(a.field_name, PROFILE_FIELDS, 'Trường xác minh');
    a.verified_by = a.verified_by === undefined ? actor : uuid(a.verified_by);
    a.verified_at = timestamp(a.verified_at);
    a.evidence_reference = text(a.evidence_reference, 'Căn cứ xác minh');
    optionalString(a, 'note');
    return a;
  });
  return o;
}
export function categoryInput(v: unknown, update = false): Obj {
  const o = object(
    v,
    update
      ? ['code', 'name', 'description', 'is_active', 'expected_updated_at']
      : ['code', 'name', 'description', 'is_active'],
  );
  if (update) o.expected_updated_at = timestamp(o.expected_updated_at);
  if (!update || o.code !== undefined) {
    o.code = text(o.code, 'Mã phân loại', 80);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(o.code)))
      return invalid('Mã phân loại không hợp lệ');
  }
  if (!update || o.name !== undefined)
    o.name = text(o.name, 'Tên phân loại', 255);
  optionalString(o, 'description');
  if (o.is_active !== undefined) o.is_active = bool(o.is_active);
  return o;
}
export function placeInput(v: unknown, actor: string, update = false): Obj {
  const o = object(
    v,
    update
      ? ['profile', 'category_ids', 'media', 'expected_updated_at']
      : ['profile', 'category_ids', 'media'],
  );
  if (update) o.expected_updated_at = timestamp(o.expected_updated_at);
  if (update && (o.category_ids === undefined || o.media === undefined))
    return invalid('PUT cần đầy đủ category_ids và media để tránh xóa ngầm');
  o.profile = profile(o.profile, actor);
  o.category_ids = list(o.category_ids ?? [], 'Phân loại', 30).map(uuid);
  if (
    new Set(o.category_ids as string[]).size !==
    (o.category_ids as string[]).length
  )
    return invalid('Phân loại trùng');
  o.media = list(o.media ?? [], 'Ảnh', 50).map((v, i) => {
    const a = object(v, [
      'id',
      'url',
      'caption',
      'credit',
      'usage_rights',
      'source_url',
      'sort_order',
      'is_cover',
    ]);
    if (a.id !== undefined) a.id = uuid(a.id);
    a.url = url(a.url);
    a.usage_rights = text(a.usage_rights, 'Quyền dùng ảnh');
    for (const k of ['caption', 'credit']) optionalString(a, k);
    if (a.source_url != null) a.source_url = url(a.source_url);
    a.sort_order = a.sort_order ?? i;
    if (!Number.isSafeInteger(a.sort_order) || Number(a.sort_order) < 0)
      return invalid('Thứ tự ảnh không hợp lệ');
    a.is_cover = bool(a.is_cover ?? false);
    return a;
  });
  const media = o.media as Obj[];
  if (media.filter((a) => a.is_cover).length > 1)
    return invalid('Chỉ một ảnh bìa');
  const ids = media.filter((a) => a.id).map((a) => a.id);
  if (new Set(ids).size !== ids.length) return invalid('ID ảnh trùng');
  return o;
}
export function publicationInput(v: unknown): Obj {
  const o = object(v, [
    'publication_status',
    'hidden_reason',
    'expected_updated_at',
  ]);
  o.publication_status = choice(
    o.publication_status,
    ['PUBLISHED', 'HIDDEN'],
    'Công khai',
  );
  o.expected_updated_at = timestamp(o.expected_updated_at);
  if (o.publication_status === 'HIDDEN')
    o.hidden_reason = text(o.hidden_reason, 'Lý do ẩn');
  else o.hidden_reason = null;
  return o;
}
export function queryInput(v: unknown): Obj {
  const o = object(v, [
    'page',
    'limit',
    'q',
    'publication_status',
    'category_id',
    'bbox',
    'lat',
    'lng',
    'radius_km',
    'radius',
  ]);
  for (const [k, def, max] of [
    ['page', 1, 10000],
    ['limit', 20, 100],
  ] as const) {
    const raw = o[k] ?? def;
    const n = Number(raw);
    if (
      !/^\d+$/.test(String(raw)) ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > max
    )
      return invalid('Phân trang không hợp lệ');
    o[k] = n;
  }
  if (o.q !== undefined) o.q = text(o.q, 'Tìm kiếm', 200);
  if (o.category_id !== undefined) o.category_id = uuid(o.category_id);
  if (o.publication_status !== undefined)
    o.publication_status = choice(
      o.publication_status,
      ['DRAFT', 'PUBLISHED', 'HIDDEN'],
      'Trạng thái',
    );
  if (o.bbox !== undefined) {
    if (typeof o.bbox !== 'string' || o.bbox.split(',').some((n) => !n.trim()))
      return invalid('bbox không hợp lệ');
    const a = o.bbox.split(',').map(Number);
    if (
      a.length !== 4 ||
      !a.every(Number.isFinite) ||
      a[0]! < -180 ||
      a[2]! > 180 ||
      a[1]! < -90 ||
      a[3]! > 90 ||
      a[0]! >= a[2]! ||
      a[1]! >= a[3]!
    )
      return invalid('bbox cần west,south,east,north hợp lệ');
    o.bbox = a;
  }
  if (o.lat !== undefined || o.lng !== undefined) {
    if (o.lat === undefined || o.lng === undefined)
      return invalid('Cần truyền đủ lat và lng');
    const lat = Number(o.lat);
    const lng = Number(o.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    )
      return invalid('Tọa độ lat/lng không hợp lệ');
    o.lat = lat;
    o.lng = lng;
  }
  const rawRadius = o.radius_km ?? o.radius;
  if (rawRadius !== undefined) {
    const radiusKm = Number(rawRadius);
    if (!Number.isFinite(radiusKm) || radiusKm < 0.1 || radiusKm > 500)
      return invalid('Bán kính lọc cần từ 0.1 đến 500 km');
    if (o.lat === undefined || o.lng === undefined)
      return invalid('Lọc theo bán kính cần kèm lat và lng');
    o.radius_km = radiusKm;
  }
  delete o.radius;
  return o;
}
