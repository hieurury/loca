import { BadRequestException } from '@nestjs/common';

export type LocationType = 'fixed' | 'mobile';
export function allowedLocationTypes(
  category: string,
  typeSlug?: string,
): LocationType[] {
  const vehicles = [
    'di-chuyen-xe-om',
    'di-chuyen-taxi',
    'di-chuyen-xe-buyt',
    'di-chuyen-xe-dich-vu',
    'di-chuyen-tau-thuyen',
  ];
  return category === 'di-chuyen' && (!typeSlug || vehicles.includes(typeSlug))
    ? ['mobile']
    : ['fixed', 'mobile'];
}

/** Validate the effective profile, including fields omitted from a PATCH. */
export function assertProfileMovement(
  baseLocation: unknown,
  details: Record<string, any>,
) {
  if (
    baseLocation != null &&
    (details.movementPattern !== undefined ||
      details.serviceRoute !== undefined)
  )
    throw new BadRequestException(
      'Cấu hình di chuyển chỉ áp dụng cho dịch vụ Di động',
    );
  if (details.movementPattern === 'free' && details.serviceRoute)
    throw new BadRequestException(
      'Di động không khai báo lộ trình hoặc tuyến cố định',
    );
  if (
    ['itinerary', 'line'].includes(details.movementPattern) &&
    (details.serviceAreaMode !== 'route' || !details.serviceRoute)
  )
    throw new BadRequestException(
      'Lộ trình và Tuyến cần đường đi được khai báo',
    );
  if (
    details.movementPattern === 'itinerary' &&
    details.serviceRoute?.stops?.length
  )
    throw new BadRequestException(
      'Lộ trình không có trạm dừng phục vụ giữa hành trình',
    );
  if (
    details.movementPattern === 'line' &&
    !details.serviceRoute?.stops?.length
  )
    throw new BadRequestException('Tuyến cần ít nhất một điểm dừng phục vụ');
}

export function profileBaseLocation(
  current: string | null | undefined,
  dto: {
    locationType?: string;
    baseLocation?: string | null;
    latitude?: number;
    longitude?: number;
  },
  category: string,
  details: Record<string, any>,
  typeSlug?: string,
): string | null {
  const type = dto.locationType ?? (current == null ? 'mobile' : 'fixed');
  if (!['fixed', 'mobile'].includes(type))
    throw new BadRequestException('Chọn Cố định hoặc Di động');
  if (
    dto.locationType !== undefined &&
    !allowedLocationTypes(category, typeSlug).includes(type as LocationType)
  )
    throw new BadRequestException('Loại dịch vụ này chỉ đăng ký Di động');
  const hasPoint = dto.latitude !== undefined || dto.longitude !== undefined;
  if (
    hasPoint &&
    (!Number.isFinite(dto.latitude) ||
      !Number.isFinite(dto.longitude) ||
      Math.abs(dto.latitude!) > 90 ||
      Math.abs(dto.longitude!) > 180)
  )
    throw new BadRequestException('Cần đủ tọa độ vĩ độ, kinh độ hợp lệ');
  let result: string | null;
  if (type === 'mobile') {
    if (dto.baseLocation != null)
      throw new BadRequestException('Di động không có tọa độ cơ sở cố định');
    result = null;
  } else {
    result = hasPoint
      ? `POINT(${dto.longitude} ${dto.latitude})`
      : dto.baseLocation !== undefined
        ? dto.baseLocation
        : (current ?? null);
    const match =
      /^POINT\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$/i.exec(
        result ?? '',
      );
    if (
      !match ||
      Math.abs(Number(match[1])) > 180 ||
      Math.abs(Number(match[2])) > 90
    )
      throw new BadRequestException('Dịch vụ Cố định cần điểm đăng ký hợp lệ');
  }
  assertProfileMovement(result, details);
  return result;
}
