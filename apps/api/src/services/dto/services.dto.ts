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
 * DTO Admin dung khi tu choi mot service dang pending (khong co revision).
 * rejectionReason bat buoc khi goi endpoint reject.
 */
export class ReviewServiceDto {
  @IsString({ message: 'Ly do tu choi phai la chuoi ky tu' })
  @IsNotEmpty({ message: 'Ly do tu choi khong duoc de trong' })
  @MaxLength(1000, { message: 'Ly do tu choi toi da 1000 ky tu' })
  rejectionReason: string;
}

/**
 * DTO Admin dung khi tu choi mot service_revision.
 */
export class RejectRevisionDto {
  @IsString({ message: 'Ly do tu choi phai la chuoi ky tu' })
  @IsNotEmpty({ message: 'Ly do tu choi khong duoc de trong khi tu choi' })
  @MaxLength(1000, { message: 'Ly do tu choi toi da 1000 ky tu' })
  rejectionReason: string;
}

/**
 * DTO Người dùng gửi khi đăng ký dịch vụ mới (POST /services).
 */
export class CreateServiceDto {
  @IsString({ message: 'Tên dịch vụ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên cơ sở dịch vụ không được để trống' })
  @MaxLength(255, { message: 'Tên dịch vụ tối đa 255 ký tự' })
  name: string;

  @IsString({ message: 'Danh mục dịch vụ không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn danh mục dịch vụ' })
  categoryId: string;

  @IsString({ message: 'Địa chỉ cơ sở dịch vụ không được để trống' })
  @IsNotEmpty({ message: 'Vui lòng nhập địa chỉ cơ sở' })
  address: string;

  @IsNumber({}, { message: 'Vĩ độ (latitude) phải là số' })
  @Type(() => Number)
  latitude: number;

  @IsNumber({}, { message: 'Kinh độ (longitude) phải là số' })
  @Type(() => Number)
  longitude: number;

  @IsString()
  @IsOptional()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  phone?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @IsString()
  @IsOptional()
  coverImageUrl?: string;

  @IsEnum(LocationType, { message: 'Loại hình vị trí không hợp lệ' })
  @IsOptional()
  locationType?: LocationType = LocationType.FIXED;
}

/**
 * DTO Quét dịch vụ lân cận theo bán kính không gian (GET /services/nearby).
 */
export class NearbyServicesDto {
  @IsNumber({}, { message: 'Vĩ độ (lat) phải là số' })
  @Type(() => Number)
  lat: number;

  @IsNumber({}, { message: 'Kinh độ (lng) phải là số' })
  @Type(() => Number)
  lng: number;

  @IsNumber({}, { message: 'Bán kính (radius) phải là số' })
  @IsOptional()
  @Type(() => Number)
  radius?: number = 1.0; // Mặc định 1.0 km

  @IsString()
  @IsOptional()
  category?: string; // Slug hoặc UUID danh mục

  @IsString()
  @IsOptional()
  keyword?: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  limit?: number = 50;
}

/**
 * DTO Tìm kiếm và phân trang dịch vụ (GET /services/search).
 */
export class SearchServicesDto {
  @IsString()
  @IsOptional()
  q?: string;

  @IsString()
  @IsOptional()
  keyword?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  lat?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  lng?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;

  @IsString()
  @IsOptional()
  sortBy?: 'distance' | 'name' | 'newest';
}

