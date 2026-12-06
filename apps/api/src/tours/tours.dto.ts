import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export type TourStopPeriod =
  | 'morning'
  | 'noon'
  | 'afternoon'
  | 'evening'
  | 'any';
export type TourStopEntityType = 'tourism' | 'service';
export type TourPlanSource = 'AI' | 'MANUAL';
export type TourPlanStatus = 'ACTIVE' | 'ARCHIVED';

export const TOUR_STOP_PERIODS: readonly TourStopPeriod[] = [
  'morning',
  'noon',
  'afternoon',
  'evening',
  'any',
];

export const TOUR_STOP_ENTITY_TYPES: readonly TourStopEntityType[] = [
  'tourism',
  'service',
];

export const TOUR_PLAN_SOURCES: readonly TourPlanSource[] = ['AI', 'MANUAL'];
export const TOUR_PLAN_STATUSES: readonly TourPlanStatus[] = [
  'ACTIVE',
  'ARCHIVED',
];

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimOptionalString(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export class TourStopInputDto {
  @ApiPropertyOptional({ enum: TOUR_STOP_PERIODS, default: 'any' })
  @IsOptional()
  @IsIn(TOUR_STOP_PERIODS, {
    message:
      'Buổi tham quan chỉ hỗ trợ sáng, trưa, chiều, tối hoặc linh hoạt.',
  })
  period?: TourStopPeriod;

  @ApiProperty({ enum: TOUR_STOP_ENTITY_TYPES })
  @IsIn(TOUR_STOP_ENTITY_TYPES, {
    message: 'Loại điểm dừng chỉ hỗ trợ địa điểm du lịch hoặc dịch vụ.',
  })
  entityType: TourStopEntityType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Mã điểm dừng phải là UUID hợp lệ.' })
  entityId: string;

  @ApiPropertyOptional({ maxLength: 260 })
  @IsOptional()
  @IsString({ message: 'Ghi chú điểm dừng phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimString(value))
  @MaxLength(260, { message: 'Ghi chú điểm dừng tối đa 260 ký tự.' })
  note?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 168 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thứ tự điểm dừng phải là số nguyên.' })
  @Min(1, { message: 'Thứ tự điểm dừng tối thiểu là 1.' })
  @Max(168, { message: 'Thứ tự điểm dừng tối đa là 168.' })
  order?: number;
}

export class TourDayInputDto {
  @ApiProperty({ minimum: 1, maximum: 14 })
  @Type(() => Number)
  @IsInt({ message: 'Số thứ tự ngày phải là số nguyên.' })
  @Min(1, { message: 'Ngày tham quan tối thiểu là ngày 1.' })
  @Max(14, { message: 'Chuyến tham quan tối đa 14 ngày.' })
  day: number;

  @ApiProperty({ minLength: 1, maxLength: 160 })
  @IsString({ message: 'Tiêu đề ngày phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimString(value))
  @MinLength(1, { message: 'Tiêu đề ngày không được để trống.' })
  @MaxLength(160, { message: 'Tiêu đề ngày tối đa 160 ký tự.' })
  title: string;

  @ApiProperty({ type: [TourStopInputDto], maxItems: 12 })
  @IsArray({ message: 'Danh sách điểm dừng phải là mảng.' })
  @ArrayMaxSize(12, { message: 'Mỗi ngày tối đa 12 điểm dừng.' })
  @ValidateNested({ each: true })
  @Type(() => TourStopInputDto)
  stops: TourStopInputDto[];
}

export class CreateTourPlanDto {
  @ApiProperty({ minLength: 1, maxLength: 160 })
  @IsString({ message: 'Tên chuyến tham quan phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimString(value))
  @MinLength(1, { message: 'Vui lòng nhập tên chuyến tham quan.' })
  @MaxLength(160, { message: 'Tên chuyến tham quan tối đa 160 ký tự.' })
  title: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString({ message: 'Mô tả chuyến tham quan phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimOptionalString(value))
  @MaxLength(1000, { message: 'Mô tả chuyến tham quan tối đa 1000 ký tự.' })
  description?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString({ message: 'Khu vực phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimOptionalString(value))
  @MaxLength(120, { message: 'Tên khu vực tối đa 120 ký tự.' })
  areaName?: string;

  @ApiPropertyOptional({ enum: TOUR_PLAN_SOURCES, default: 'MANUAL' })
  @IsOptional()
  @IsIn(TOUR_PLAN_SOURCES, {
    message: 'Nguồn chuyến tham quan chỉ hỗ trợ AI hoặc MANUAL.',
  })
  source?: TourPlanSource;

  @ApiProperty({ type: [TourDayInputDto], minItems: 1, maxItems: 14 })
  @IsArray({ message: 'Lịch trình theo ngày phải là mảng.' })
  @ArrayMinSize(1, { message: 'Chuyến tham quan phải có ít nhất 1 ngày.' })
  @ArrayMaxSize(14, { message: 'Chuyến tham quan tối đa 14 ngày.' })
  @ValidateNested({ each: true })
  @Type(() => TourDayInputDto)
  days: TourDayInputDto[];
}

export class UpdateTourPlanDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 160 })
  @IsOptional()
  @IsString({ message: 'Tên chuyến tham quan phải là chuỗi ký tự.' })
  @Transform(({ value }) => trimString(value))
  @MinLength(1, { message: 'Tên chuyến tham quan không được để trống.' })
  @MaxLength(160, { message: 'Tên chuyến tham quan tối đa 160 ký tự.' })
  title?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString({ message: 'Mô tả chuyến tham quan phải là chuỗi ký tự.' })
  @Transform(({ value }) => (value === null ? '' : trimString(value)))
  @MaxLength(1000, { message: 'Mô tả chuyến tham quan tối đa 1000 ký tự.' })
  description?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString({ message: 'Khu vực phải là chuỗi ký tự.' })
  @Transform(({ value }) => (value === null ? '' : trimString(value)))
  @MaxLength(120, { message: 'Tên khu vực tối đa 120 ký tự.' })
  areaName?: string;

  @ApiPropertyOptional({ enum: TOUR_PLAN_STATUSES })
  @IsOptional()
  @IsIn(TOUR_PLAN_STATUSES, {
    message: 'Trạng thái chuyến tham quan chỉ hỗ trợ ACTIVE hoặc ARCHIVED.',
  })
  status?: TourPlanStatus;

  @ApiPropertyOptional({ type: [TourDayInputDto], minItems: 1, maxItems: 14 })
  @IsOptional()
  @IsArray({ message: 'Lịch trình theo ngày phải là mảng.' })
  @ArrayMinSize(1, { message: 'Chuyến tham quan phải có ít nhất 1 ngày.' })
  @ArrayMaxSize(14, { message: 'Chuyến tham quan tối đa 14 ngày.' })
  @ValidateNested({ each: true })
  @Type(() => TourDayInputDto)
  days?: TourDayInputDto[];
}

export class ListTourPlansQueryDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'ARCHIVED', 'ALL'], default: 'ALL' })
  @IsOptional()
  @IsIn(['ACTIVE', 'ARCHIVED', 'ALL'], {
    message: 'Bộ lọc trạng thái không hợp lệ.',
  })
  status?: 'ACTIVE' | 'ARCHIVED' | 'ALL';

  @ApiPropertyOptional({ enum: TOUR_PLAN_SOURCES })
  @IsOptional()
  @IsIn(TOUR_PLAN_SOURCES, {
    message: 'Bộ lọc nguồn tạo chuyến tham quan không hợp lệ.',
  })
  source?: TourPlanSource;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên.' })
  @Min(1)
  @Max(50)
  limit?: number;
}

export class TourCatalogSearchQueryDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimOptionalString(value))
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ enum: ['all', 'tourism', 'service'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'tourism', 'service'], {
    message: 'Loại tìm kiếm chỉ hỗ trợ all, tourism hoặc service.',
  })
  kind?: 'all' | 'tourism' | 'service';

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => trimOptionalString(value))
  @MaxLength(80)
  categorySlug?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  includeUtility?: boolean;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  radiusKm?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 20, default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}

export interface StoredTourStopSnapshot {
  order: number;
  period: TourStopPeriod;
  entityType: TourStopEntityType;
  entityId: string;
  name: string;
  address: string | null;
  categoryName: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl: string | null;
  note: string;
}

export interface StoredTourDaySnapshot {
  day: number;
  title: string;
  stops: StoredTourStopSnapshot[];
}

export interface TourStopItem extends StoredTourStopSnapshot {
  currentlyOnline?: boolean;
  available: boolean;
}

export interface TourDayItem {
  day: number;
  title: string;
  stops: TourStopItem[];
}

export interface TourPlanSummary {
  id: string;
  title: string;
  description: string | null;
  areaName: string | null;
  source: TourPlanSource;
  status: TourPlanStatus;
  daysCount: number;
  stopsCount: number;
  previewThumbnailUrl: string | null;
  previewStopNames: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TourPlanDetail extends TourPlanSummary {
  days: TourDayItem[];
}

export interface TourCatalogItem {
  entityType: TourStopEntityType;
  id: string;
  name: string;
  address: string | null;
  categorySlug?: string | null;
  categoryName: string | null;
  serviceTypeName?: string | null;
  coordinates: [number, number] | null;
  thumbnailUrl: string | null;
  currentlyOnline?: boolean;
  distanceKm: number | null;
}
