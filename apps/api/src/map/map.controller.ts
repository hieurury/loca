import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  BadRequestException,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MapService } from './map.service.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';

export class MultiStopPointDto {
  @Type(() => Number)
  @IsNumber({}, { message: 'lat phải là số hợp lệ' })
  @Min(-90, { message: 'lat phải nằm trong [-90, 90]' })
  @Max(90, { message: 'lat phải nằm trong [-90, 90]' })
  lat!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'lng phải là số hợp lệ' })
  @Min(-180, { message: 'lng phải nằm trong [-180, 180]' })
  @Max(180, { message: 'lng phải nằm trong [-180, 180]' })
  lng!: number;
}

export class MultiStopDirectionsDto {
  @IsArray({ message: 'points phải là mảng tọa độ' })
  @ArrayMinSize(2, { message: 'Cần ít nhất 2 điểm để định tuyến' })
  @ArrayMaxSize(16, { message: 'Tối đa 16 điểm mỗi lượt định tuyến' })
  @ValidateNested({ each: true })
  @Type(() => MultiStopPointDto)
  points!: MultiStopPointDto[];

  @IsOptional()
  @IsIn(['bike', 'car', 'taxi', 'hd'], {
    message: 'vehicle phải là một trong: bike, car, taxi, hd',
  })
  vehicle?: 'bike' | 'car' | 'taxi' | 'hd';
}

// ─────────────────────────────────────────────────────────────────────────────
// Rate limiting don gian: luu so lan goi per IP per cua so thoi gian
// Khong dung Throttler module de tranh them dependency, nhung van chong spam hieu qua.
// ─────────────────────────────────────────────────────────────────────────────
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 phut
const RATE_LIMIT_MAX_REQUESTS = 60;   // 60 request/phut/IP

interface RateLimitEntry {
  count: number;
  windowStart: number;
}
const rateLimitStore = new Map<string, RateLimitEntry>();

function checkRateLimit(ip: string): void {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(ip, { count: 1, windowStart: now });
    return;
  }
  entry.count++;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    throw new ForbiddenException(
      `Vuot qua gioi han ${RATE_LIMIT_MAX_REQUESTS} yeu cau/phut. Vui long thu lai sau 1 phut.`,
    );
  }
}

// Lam sach store moi 5 phut de tranh memory leak
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitStore.entries()) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS * 2) {
      rateLimitStore.delete(ip);
    }
  }
}, 5 * 60_000);

// ─────────────────────────────────────────────────────────────────────────────
// Helpers validation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Kiem tra dinh dang "lat,lng" (gia tri so hop le).
 * Vi du: "10.0371,105.7882"
 */
function validateLatLng(value: string | undefined, fieldName: string): void {
  if (!value || typeof value !== 'string') {
    throw new BadRequestException(`${fieldName} la bat buoc`);
  }
  const parts = value.split(',');
  if (parts.length !== 2) {
    throw new BadRequestException(`${fieldName} phai co dinh dang "lat,lng" (vi du: 10.0371,105.7882)`);
  }
  const [lat, lng] = parts.map(Number);
  if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new BadRequestException(`${fieldName} co gia tri toa do khong hop le`);
  }
}

function getClientIp(req: any): string {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req?.socket?.remoteAddress || 'unknown';
}

// ─────────────────────────────────────────────────────────────────────────────
// Controller
// ─────────────────────────────────────────────────────────────────────────────

import { ApiTags } from '@nestjs/swagger';

@ApiTags('map')
@Controller()
export class MapController {
  constructor(private readonly mapService: MapService) {}

  @Get('map')
  @HttpCode(HttpStatus.OK)
  getMap(): any {
    return this.mapService.getMap();
  }

  /**
   * Proxy Goong Directions API.
   * A6: Rate limiting + validation toa do.
   * GET /directions?origin=lat,lng&destination=lat,lng&vehicle=bike
   */
  @Get('directions')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getDirections(
    @Query('origin') origin: string,
    @Query('destination') destination: string,
    @Query('vehicle') vehicle = 'bike',
    @Req() req: any,
  ): Promise<any> {
    checkRateLimit(getClientIp(req));
    validateLatLng(origin, 'origin');
    validateLatLng(destination, 'destination');
    const allowedVehicles = ['bike', 'car', 'taxi', 'hd'];
    if (!allowedVehicles.includes(vehicle)) {
      throw new BadRequestException(`vehicle phai la mot trong: ${allowedVehicles.join(', ')}`);
    }
    return this.mapService.getDirections(origin, destination, vehicle);
  }

  /**
   * Proxy Goong Directions API cho tuyen nhieu diem dung (VD: chặng Ban -> Diem 1 -> Diem 2 ...).
   * POST /directions/multi
   */
  @Post('directions/multi')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getMultiStopDirections(
    @Body() body: MultiStopDirectionsDto,
    @Req() req: any,
  ): Promise<any> {
    checkRateLimit(getClientIp(req));
    const points = Array.isArray(body?.points) ? body.points : [];
    if (points.length < 2 || points.length > 16) {
      throw new BadRequestException('points phải chứa từ 2 đến 16 điểm tọa độ');
    }
    for (const p of points) {
      if (
        !p ||
        typeof p.lat !== 'number' ||
        typeof p.lng !== 'number' ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lng) ||
        p.lat < -90 ||
        p.lat > 90 ||
        p.lng < -180 ||
        p.lng > 180
      ) {
        throw new BadRequestException('Tọa độ điểm định tuyến không hợp lệ');
      }
    }
    const allowedVehicles = ['bike', 'car', 'taxi', 'hd'] as const;
    const vehicle = body?.vehicle ?? 'bike';
    if (!allowedVehicles.includes(vehicle)) {
      throw new BadRequestException(`vehicle phải là một trong: ${allowedVehicles.join(', ')}`);
    }
    return this.mapService.getMultiStopDirections(points, vehicle);
  }

  /**
   * Reverse Geocode: Toa do -> Dia chi van ban.
   * A6: Rate limiting + validate so.
   * GET /geocode/reverse?lat=10.0371&lng=105.7882
   */
  @Get('geocode/reverse')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async reverseGeocode(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Req() req: any,
  ): Promise<any> {
    checkRateLimit(getClientIp(req));
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      throw new BadRequestException('lat phai la so trong khoang [-90, 90]');
    }
    if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      throw new BadRequestException('lng phai la so trong khoang [-180, 180]');
    }
    return this.mapService.reverseGeocode(latNum, lngNum);
  }

  /**
   * Forward Geocode: Dia chi van ban -> Toa do.
   * A6: Rate limiting + gioi han do dai.
   * GET /geocode/forward?address=...
   */
  @Get('geocode/forward')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async forwardGeocode(
    @Query('address') address: string,
    @Req() req: any,
  ): Promise<any> {
    checkRateLimit(getClientIp(req));
    if (!address || typeof address !== 'string' || address.trim() === '') {
      throw new BadRequestException('address la bat buoc');
    }
    if (address.length > 500) {
      throw new BadRequestException('address khong duoc vuot qua 500 ky tu');
    }
    return this.mapService.forwardGeocode(address.trim());
  }

  /**
   * Place Autocomplete: Goi y tim kiem dia chi.
   * A6: Rate limiting + gioi han do dai input.
   * GET /places/autocomplete?input=...&location=lat,lng
   */
  @Get('places/autocomplete')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async placeAutocomplete(
    @Query('input') input: string,
    @Query('location') location?: string,
    @Req() req?: any,
  ): Promise<any> {
    if (req) checkRateLimit(getClientIp(req));
    if (!input || typeof input !== 'string' || input.trim() === '') {
      throw new BadRequestException('input la bat buoc');
    }
    if (input.length > 200) {
      throw new BadRequestException('input khong duoc vuot qua 200 ky tu');
    }
    // Neu co location, validate dinh dang
    if (location !== undefined) {
      validateLatLng(location, 'location');
    }
    return this.mapService.placeAutocomplete(input.trim(), location);
  }

  /**
   * Place Detail: Lay toa do tu place_id.
   * A6: Rate limiting + validate place_id (chi cho phep ky tu alphanumeric).
   * GET /places/detail?place_id=...
   */
  @Get('places/detail')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async placeDetail(
    @Query('place_id') placeId: string,
    @Req() req: any,
  ): Promise<any> {
    checkRateLimit(getClientIp(req));
    if (!placeId || typeof placeId !== 'string' || placeId.trim() === '') {
      throw new BadRequestException('place_id la bat buoc');
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(placeId)) {
      throw new BadRequestException('place_id chi duoc chua ky tu alphanumeric, gan ngang va duoi');
    }
    if (placeId.length > 200) {
      throw new BadRequestException('place_id khong duoc vuot qua 200 ky tu');
    }
    return this.mapService.placeDetail(placeId);
  }
}
