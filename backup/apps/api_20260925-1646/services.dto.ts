import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  IsEnum,
  MaxLength,
  IsNumber,
  IsBoolean,
  IsLatitude,
  IsLongitude,
} from 'class-validator';
import { Type } from 'class-transformer';
import { OperatingStatus, LocationType } from '../enums/services.enums.js';

/**
 * DTO Provider dùng khi cập nhật thông tin dịch vụ (PATCH /services/:id).
 * Toàn bộ trường đều optional – chỉ các trường được gửi mới được xử lý.
 */
export class UpdateServiceDto {
  @IsString({ message: 'Tên dịch vụ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên dịch vụ không được để trống' })
  @MaxLength(255, { message: 'Tên dịch vụ tối đa 255 ký tự' })
  @IsOptional()
  name?: string;

  @IsString({ message: 'Mô tả phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @IsUUID('4', { message: 'category_id không hợp lệ' })
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @IsString()
  @IsOptional()
  coverImageUrl?: string;

  @IsString()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  /**
   * Toạ độ WKT, ví dụ "POINT(106.6297 10.8231)".
   * Client chịu trách nhiệm format đúng WKT trước khi gửi.
   */
  @IsString()
  @IsOptional()
  location?: string;

  @IsEnum(LocationType, { message: 'Loại vị trí không hợp lệ' })
  @IsOptional()
  locationType?: LocationType;
}

/**
 * DTO Provider dùng khi toggle trạng thái vận hành (PATCH /services/:id/status).
 * Tách biệt khỏi UpdateServiceDto để tránh lẫn với luồng approval.
 */
export class UpdateOperatingStatusDto {
  @IsEnum(OperatingStatus, { message: 'Trạng thái vận hành không hợp lệ' })
  @IsNotEmpty()
  status: OperatingStatus;
}

/**
 * DTO Admin dùng khi duyệt/từ chối một service đang pending (không có revision).
 */
export class ReviewServiceDto {
  @IsString()
  @IsOptional()
  rejectionReason?: string;
}

/**
 * DTO Admin dùng khi từ chối một service_revision.
 */
export class RejectRevisionDto {
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Lý do từ chối không được để trống khi từ chối' })
  rejectionReason: string;
}
