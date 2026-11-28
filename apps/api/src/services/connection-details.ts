import { BadRequestException } from '@nestjs/common';
import {
  profileSchemaForCategory,
  type ProfileSchema,
} from './profile-schema.js';

/** Reviewed public profile data. Never grants booking/module permissions. */
export function validateConnectionDetails(
  value: unknown,
  schema: string | Readonly<ProfileSchema>,
): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Thông tin kết nối phải là một đối tượng');
  }
  const input = value as Record<string, unknown>;
  const descriptor =
    typeof schema === 'string' ? profileSchemaForCategory(schema) : schema;
  if (
    input.profileKind !== undefined &&
    input.profileKind !== descriptor.profileKind
  ) {
    throw new BadRequestException('Mẫu hồ sơ không phù hợp loại dịch vụ');
  }
  if (input.schemaVersion === 2) return validateV2(input, descriptor);
  if (!Object.keys(input).length) return {};
  const group = descriptor.profileKind;
  if (
    group === 'generic' ||
    input.group !== group ||
    input.schemaVersion !== 1
  ) {
    throw new BadRequestException(
      'Thông tin kết nối không phù hợp loại dịch vụ',
    );
  }
  const common = [
    'schemaVersion',
    'profileKind',
    'group',
    'languages',
    'hours',
    'priceFrom',
    'priceTo',
    'priceUnit',
    'deliveryBasePrice',
    'deliveryBaseDistanceKm',
    'deliveryExtraPricePerKm',
    'notes',
  ];
  const allowed = new Set([
    ...common,
    ...(group === 'transport'
      ? ['vehicle', 'seats', 'serviceArea']
      : ['highlights', 'diningOptions']),
  ]);
  if (Object.keys(input).some((k) => !allowed.has(k)))
    throw new BadRequestException('Có trường cấu hình không được hỗ trợ');
  const out: Record<string, unknown> = {
    schemaVersion: 1,
    profileKind: group,
    group,
  };
  for (const key of [
    'hours',
    'priceUnit',
    'notes',
    'vehicle',
    'serviceArea',
    'highlights',
  ]) {
    if (input[key] === undefined || input[key] === '') continue;
    if (
      typeof input[key] !== 'string' ||
      (input[key] as string).length >
        (key === 'notes' || key === 'highlights' ? 1000 : 200)
    ) {
      throw new BadRequestException(
        `Thông tin ${key} không hợp lệ hoặc quá dài`,
      );
    }
    out[key] = (input[key] as string).trim();
  }
  for (const key of [
    'priceFrom',
    'priceTo',
    'deliveryBasePrice',
    'deliveryBaseDistanceKm',
    'deliveryExtraPricePerKm',
    'seats',
  ]) {
    if (input[key] === undefined) continue;
    const v = input[key];
    if (
      typeof v !== 'number' ||
      !Number.isFinite(v) ||
      v < (key === 'seats' ? 1 : 0) ||
      v > (key === 'seats' ? 60 : 1_000_000_000) ||
      (key === 'seats' && !Number.isInteger(v))
    ) {
      throw new BadRequestException(`Giá trị ${key} không hợp lệ`);
    }
    out[key] = v;
  }
  const deliveryKeys = [
    'deliveryBasePrice',
    'deliveryBaseDistanceKm',
    'deliveryExtraPricePerKm',
  ];
  if (
    deliveryKeys.some((k) => out[k] !== undefined) &&
    (!deliveryKeys.every((k) => typeof out[k] === 'number') ||
      Number(out.deliveryBaseDistanceKm) <= 0 ||
      group !== 'transport')
  )
    throw new BadRequestException(
      'Cần đủ giá cơ bản, số km lớn hơn 0 và giá vượt km cho vận chuyển',
    );
  if (
    typeof out.priceFrom === 'number' &&
    typeof out.priceTo === 'number' &&
    out.priceTo < out.priceFrom
  )
    throw new BadRequestException(
      'Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu',
    );
  if (
    (out.priceFrom !== undefined || out.priceTo !== undefined) &&
    !out.priceUnit
  )
    throw new BadRequestException('Cần đơn vị cho giá tham khảo');
  for (const key of ['languages', 'diningOptions']) {
    if (input[key] === undefined) continue;
    const a = input[key];
    if (
      !Array.isArray(a) ||
      a.length > 8 ||
      a.some((v) => typeof v !== 'string' || !v.trim() || v.length > 60)
    )
      throw new BadRequestException(`Danh sách ${key} không hợp lệ`);
    if (
      key === 'diningOptions' &&
      a.some((v) => !['eat_in', 'takeaway'].includes(v))
    )
      throw new BadRequestException('Hình thức phục vụ ăn uống không hợp lệ');
    out[key] = [...new Set(a.map((v) => v.trim()))];
  }
  return out;
}

const LANGUAGE_CODES = [
  'vi',
  'en',
  'zh',
  'ko',
  'ja',
  'fr',
  'ru',
  'th',
  'de',
  'es',
];
function validateV2(
  input: Record<string, unknown>,
  descriptor: Readonly<ProfileSchema>,
): Record<string, unknown> {
  const fail = (message: string): never => {
    throw new BadRequestException(message);
  };
  const group = descriptor.profileKind;
  if (!group || input.group !== group) fail('Cấu hình không phù hợp danh mục');
  const allowed = [
    'schemaVersion',
    'profileKind',
    'group',
    'schedule',
    'languages',
    'notes',
    'businessType',
    'rideCapacity',
    'movementPattern',
    'movementSchemaVersion',
    ...(group === 'food'
      ? ['menu', 'diningOptions']
      : group === 'transport'
        ? [
            'vehicleType',
            'vehicle',
            'seats',
            'serviceArea',
            'serviceAreaMode',
            'serviceRoute',
            'priceFrom',
            'priceTo',
            'priceUnit',
            'deliveryBasePrice',
            'deliveryBaseDistanceKm',
            'deliveryExtraPricePerKm',
          ]
        : []),
  ];
  if (Object.keys(input).some((k) => !allowed.includes(k)))
    fail('Có trường cấu hình không được hỗ trợ');
  const out: Record<string, any> = {
    schemaVersion: 2,
    profileKind: group,
    group,
  };
  function text(value: unknown, max: number, label: string) {
    if (typeof value !== 'string' || value.length > max)
      return fail(label + ' không hợp lệ');
    return value.trim();
  }
  if (input.movementPattern !== undefined) {
    if (
      group !== 'transport' ||
      !['free', 'itinerary', 'line'].includes(input.movementPattern as string)
    )
      fail('Cách vận hành không hợp lệ');
    out.movementPattern = input.movementPattern;
    out.movementSchemaVersion = 1;
  }
  if (
    input.movementSchemaVersion !== undefined &&
    (input.movementSchemaVersion !== 1 || input.movementPattern === undefined)
  )
    fail('Phiên bản cấu hình di chuyển không hợp lệ');
  if (input.rideCapacity !== undefined) {
    if (
      typeof input.rideCapacity !== 'number' ||
      !Number.isInteger(input.rideCapacity) ||
      input.rideCapacity < 1 ||
      input.rideCapacity > 100
    )
      fail('Số yêu cầu phục vụ đồng thời phải từ 1 đến 100');
    out.rideCapacity = input.rideCapacity;
  }
  if (input.businessType !== undefined)
    out.businessType = text(input.businessType, 200, 'Loại hình cụ thể');
  if (input.notes !== undefined) out.notes = text(input.notes, 1000, 'Lưu ý');
  if (input.languages !== undefined) {
    if (
      !Array.isArray(input.languages) ||
      input.languages.length > 10 ||
      input.languages.some((x) => !LANGUAGE_CODES.includes(x))
    )
      fail('Ngôn ngữ không hợp lệ');
    out.languages = [...new Set(input.languages as string[])];
  }
  if (input.schedule !== undefined) {
    const v = input.schedule as any;
    if (
      !v ||
      typeof v !== 'object' ||
      Array.isArray(v) ||
      Object.keys(v).some((k) => !['days', 'opensAt', 'closesAt'].includes(k))
    )
      fail('Lịch phục vụ không hợp lệ');
    const opensAt = typeof v.opensAt === 'string' ? v.opensAt.trim() : '';
    const closesAt = typeof v.closesAt === 'string' ? v.closesAt.trim() : '';
    const hasEmptySchedule =
      (!Array.isArray(v.days) || v.days.length === 0) && !opensAt && !closesAt;
    if (!hasEmptySchedule) {
      if (
        !Array.isArray(v.days) ||
        !v.days.length ||
        v.days.length > 7 ||
        v.days.some(
          (n: unknown) =>
            !Number.isInteger(n) || Number(n) < 1 || Number(n) > 7,
        ) ||
        new Set(v.days).size !== v.days.length
      )
        fail('Chọn ngày hoạt động hợp lệ');
      if (
        (v.opensAt !== undefined && typeof v.opensAt !== 'string') ||
        (v.closesAt !== undefined && typeof v.closesAt !== 'string')
      )
        fail('Giờ phục vụ không hợp lệ');
      const allDay =
        (!opensAt && !closesAt) ||
        (opensAt === '00:00' && closesAt === '00:00');
      if (!allDay) {
        if (!opensAt || !closesAt)
          fail('Chọn đủ giờ bắt đầu và kết thúc, hoặc để trống để áp dụng cả ngày (24h)');
        const time = /^([01]\d|2[0-3]):[0-5]\d$/;
        if (
          !time.test(opensAt) ||
          !time.test(closesAt) ||
          opensAt === closesAt
        )
          fail('Chọn giờ mở và đóng cửa khác nhau');
      }
      out.schedule = {
        days: [...v.days].sort((a, b) => a - b),
        opensAt: allDay ? '00:00' : opensAt,
        closesAt: allDay ? '23:59' : closesAt,
      };
    }
  }
  if (group === 'food') {
    if (input.diningOptions !== undefined) {
      if (
        !Array.isArray(input.diningOptions) ||
        input.diningOptions.length > 2 ||
        input.diningOptions.some((x) => !['eat_in', 'takeaway'].includes(x))
      )
        fail('Hình thức phục vụ không hợp lệ');
      out.diningOptions = [...new Set(input.diningOptions as string[])];
    }
    if (input.menu !== undefined) {
      if (!Array.isArray(input.menu) || input.menu.length > 50)
        fail('Thực đơn tối đa 50 món');
      out.menu = (input.menu as unknown[]).map((v: any) => {
        if (
          !v ||
          typeof v !== 'object' ||
          Array.isArray(v) ||
          Object.keys(v).some(
            (k) => !['name', 'price', 'imageUrl', 'description'].includes(k),
          )
        )
          fail('Món ăn không hợp lệ');
        const item: Record<string, unknown> = {
          name: text(v.name, 120, 'Tên món'),
        };
        if (!item.name) fail('Nhập tên món');
        if (v.price !== undefined) {
          if (
            typeof v.price !== 'number' ||
            !Number.isFinite(v.price) ||
            v.price < 0 ||
            v.price > 1e9
          )
            fail('Giá món không hợp lệ');
          item.price = v.price;
        }
        if (v.description !== undefined)
          item.description = text(v.description, 500, 'Mô tả món');
        if (v.imageUrl) {
          const url = text(v.imageUrl, 2048, 'Ảnh món');
          if (!/^\/uploads\/[\w./-]+$/.test(url)) {
            try {
              const parsed = new URL(url);
              if (
                !['http:', 'https:'].includes(parsed.protocol) ||
                !parsed.hostname ||
                parsed.username ||
                parsed.password
              )
                fail('Đường dẫn ảnh không hợp lệ');
            } catch {
              fail('Đường dẫn ảnh không hợp lệ');
            }
          }
          item.imageUrl = url;
        }
        return item;
      });
    }
  } else if (group === 'transport') {
    const legacy = validateConnectionDetails(
      {
        ...Object.fromEntries(
          Object.entries(input).filter(([k]) =>
            [
              'vehicle',
              'seats',
              'serviceArea',
              'priceFrom',
              'priceTo',
              'priceUnit',
              'deliveryBasePrice',
              'deliveryBaseDistanceKm',
              'deliveryExtraPricePerKm',
            ].includes(k),
          ),
        ),
        schemaVersion: 1,
        group,
      },
      descriptor,
    );
    Object.assign(
      out,
      Object.fromEntries(
        Object.entries(legacy).filter(
          ([k]) => !['schemaVersion', 'group'].includes(k),
        ),
      ),
    );
    if (input.serviceAreaMode !== undefined) {
      if (!['manual', 'route'].includes(input.serviceAreaMode as string))
        fail('Chế độ khu vực không hợp lệ');
      out.serviceAreaMode = input.serviceAreaMode;
    }
    if (input.serviceAreaMode === 'route') {
      const r = input.serviceRoute as any;
      if (
        !r ||
        typeof r !== 'object' ||
        Array.isArray(r) ||
        Object.keys(r).some(
          (k) =>
            ![
              'waypoints',
              'vehicle',
              'geometry',
              'distanceMeters',
              'durationSeconds',
              'stops',
              'waypointIds',
              'pathSource',
              'waypointGeometryIndices',
            ].includes(k),
        )
      )
        fail('Tuyến phục vụ không hợp lệ');
      if (
        !['bike', 'car', 'boat'].includes(r.vehicle) ||
        !Array.isArray(r.waypoints) ||
        r.waypoints.length < 2 ||
        r.waypoints.length > 64
      )
        fail('Chọn từ 2 đến 64 điểm và phương tiện phù hợp');
      if (
        r.waypoints.some(
          (p: any, i: number) =>
            !Array.isArray(p) ||
            p.length !== 2 ||
            p.some(
              (n: unknown) => typeof n !== 'number' || !Number.isFinite(n),
            ) ||
            Math.abs(p[0]) > 180 ||
            Math.abs(p[1]) > 90 ||
            (i > 0 &&
              p[0] === r.waypoints[i - 1][0] &&
              p[1] === r.waypoints[i - 1][1]),
        )
      )
        fail('Tọa độ tuyến không hợp lệ hoặc trùng nhau');
      if (
        (input.vehicleType === 'boat' && r.vehicle !== 'boat') ||
        (input.vehicleType &&
          input.vehicleType !== 'boat' &&
          r.vehicle === 'boat')
      )
        fail(
          'Chọn Đường thủy cho tàu thuyền, đường bộ cho phương tiện trên cạn',
        );
      const validId = (v: unknown) =>
        typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
      const ids = r.waypointIds;
      if (
        ids !== undefined &&
        (!Array.isArray(ids) ||
          ids.length !== r.waypoints.length ||
          ids.some((v: unknown) => !validId(v)) ||
          new Set(ids).size !== ids.length)
      )
        fail('Mã điểm định hướng không hợp lệ hoặc trùng');
      const stops = r.stops ?? [];
      if (!Array.isArray(stops) || stops.length > r.waypoints.length)
        fail('Danh sách điểm dừng không hợp lệ');
      const indices = new Set<number>();
      const stopIds = new Set<string>();
      const normalizedStops = stops
        .map((stop: any) => {
          if (
            !stop ||
            typeof stop !== 'object' ||
            Array.isArray(stop) ||
            Object.keys(stop).some(
              (k) =>
                ![
                  'id',
                  'waypointId',
                  'waypointIndex',
                  'label',
                  'description',
                  'imageUrls',
                  'activities',
                  'dwellSeconds',
                ].includes(k),
            )
          )
            fail('Điểm dừng không hợp lệ');
          if (
            !Number.isInteger(stop.waypointIndex) ||
            stop.waypointIndex < 0 ||
            stop.waypointIndex >= r.waypoints.length ||
            indices.has(stop.waypointIndex)
          )
            fail('Chỉ số điểm dừng không hợp lệ hoặc trùng nhau');
          indices.add(stop.waypointIndex);
          const out: Record<string, unknown> = {
            waypointIndex: stop.waypointIndex,
          };
          if (stop.id !== undefined) {
            if (!validId(stop.id) || stopIds.has(stop.id))
              fail('Mã điểm dừng không hợp lệ hoặc trùng');
            stopIds.add(stop.id);
            out.id = stop.id;
          }
          if (stop.waypointId !== undefined) {
            if (!ids || ids[stop.waypointIndex] !== stop.waypointId)
              fail('Liên kết điểm dừng không khớp');
            out.waypointId = stop.waypointId;
          }
          if (stop.description !== undefined)
            out.description = text(
              stop.description,
              1000,
              'Hướng dẫn điểm đón',
            );
          if (stop.imageUrls !== undefined) {
            if (!Array.isArray(stop.imageUrls) || stop.imageUrls.length > 5)
              fail('Mỗi điểm dừng tối đa 5 ảnh');
            out.imageUrls = stop.imageUrls.map((v: unknown) => {
              const url = text(v, 2048, 'Ảnh điểm dừng');
              if (!/^\/uploads\/[\w./-]+$/.test(url)) {
                try {
                  const u = new URL(url);
                  if (
                    !['http:', 'https:'].includes(u.protocol) ||
                    u.username ||
                    u.password
                  )
                    fail('Ảnh điểm dừng không hợp lệ');
                } catch {
                  fail('Ảnh điểm dừng không hợp lệ');
                }
              }
              return url;
            });
          }
          if (stop.activities !== undefined) {
            if (
              !Array.isArray(stop.activities) ||
              !stop.activities.length ||
              stop.activities.some(
                (v: unknown) =>
                  !['pickup', 'dropoff', 'rest'].includes(v as string),
              )
            )
              fail('Hoạt động điểm dừng không hợp lệ');
            out.activities = [...new Set(stop.activities)];
          }
          if (stop.label !== undefined)
            out.label = text(stop.label, 120, 'Tên điểm dừng');
          if (stop.dwellSeconds !== undefined) {
            if (
              stop.dwellSeconds !== null &&
              (!Number.isInteger(stop.dwellSeconds) ||
                stop.dwellSeconds < 0 ||
                stop.dwellSeconds > 600)
            )
              fail('Thời gian dừng phải từ 0 đến 600 giây');
            out.dwellSeconds = stop.dwellSeconds;
          }
          return out;
        })
        .sort((a: any, b: any) => a.waypointIndex - b.waypointIndex);
      // These are provider-declared stops, not verified physical stations.
      if (input.movementPattern === 'itinerary' && normalizedStops.length)
        fail('Lộ trình không có trạm dừng phục vụ');
      if (
        input.movementPattern === 'line' &&
        (!normalizedStops.length ||
          normalizedStops.some((s: any) => !s.label?.trim()))
      )
        fail('Tuyến cần điểm dừng có tên');
      out.serviceRoute = {
        waypoints: r.waypoints.map((p: number[]) => [...p]),
        ...(ids ? { waypointIds: [...ids] } : {}),
        vehicle: r.vehicle,
        stops: normalizedStops,
      };
      delete out.serviceArea;
    } else if (input.serviceRoute !== undefined)
      fail('Chọn chế độ tạo tuyến để lưu tuyến đường');
    if (
      ['itinerary', 'line'].includes(input.movementPattern as string) &&
      input.serviceAreaMode !== 'route'
    )
      fail('Lộ trình và Tuyến cần khai báo đường đi');
    if (input.movementPattern === 'free' && input.serviceAreaMode === 'route')
      fail('Di động không khai báo đường cố định');
    if (input.vehicleType !== undefined) {
      if (
        ![
          'motorbike',
          'car',
          'taxi',
          'van',
          'bicycle',
          'bus',
          'electric',
          'cyclo',
          'boat',
          'truck',
          'other',
        ].includes(input.vehicleType as string)
      )
        fail('Loại phương tiện không hợp lệ');
      out.vehicleType = input.vehicleType;
    }
  }
  return out;
}
