import {
  IsString,
  IsObject,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  IsEnum,
  MaxLength,
  IsNumber,
  IsBoolean,
  IsDateString,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { OperatingStatus, ApprovalStatus } from '../enums/services.enums.js';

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

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  // backgroundUrl thay thế coverImageUrl cũ
  @IsString()
  @IsOptional()
  backgroundUrl?: string;

  @IsString()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  @IsOptional()
  phone?: string;

  @IsString()
  @MaxLength(255, { message: 'Website tối đa 255 ký tự' })
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  address?: string;

  /**
   * Toạ độ cơ sở WKT, ví dụ "POINT(106.6297 10.8231)".
   * Client chịu trách nhiệm format đúng WKT trước khi gửi.
   */
  @IsString()
  @IsOptional()
  baseLocation?: string;

  @IsNumber({}, { message: 'Vĩ độ phải là số' })
  @Type(() => Number)
  @IsOptional()
  latitude?: number;

  @IsNumber({}, { message: 'Kinh độ phải là số' })
  @Type(() => Number)
  @IsOptional()
  longitude?: number;

  @IsString()
  @IsOptional()
  coverImageUrl?: string;

  @IsString()
  @IsOptional()
  serviceTypeSlug?: string;

  @IsString()
  @IsOptional()
  serviceTypeId?: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  locationType?: string;

  @IsOptional()
  @IsObject()
  connectionDetails?: Record<string, unknown>;

  @IsOptional()
  serviceConfig?: Record<string, any>;
}

/**
 * DTO Provider dùng khi toggle trạng thái vận hành (PATCH /services/:id/status).
 * Tách biệt khỏi UpdateServiceDto để tránh lẫn với luồng approval.
 */
export class UpdateOperatingStatusDto {
  @IsBoolean({ message: 'Trạng thái hoạt động (isActive) phải là kiểu boolean' })
  @IsOptional()
  isActive?: boolean;

  @IsEnum(OperatingStatus, { message: 'Trạng thái vận hành không hợp lệ' })
  @IsOptional()
  status?: OperatingStatus;

  @IsOptional()
  @IsDateString({}, { message: 'pausedUntil phải đúng định dạng ISO 8601' })
  pausedUntil?: string;
}

/**
 * DTO Provider dùng khi cập nhật vị trí thời gian thực & trạng thái hiện diện (PATCH /services/:id/presence).
 * Áp dụng cho các dịch vụ di động (xe ôm, giao hàng...) hoặc chia sẻ vị trí live.
 */
export class UpdatePresenceDto {
  @IsEnum(OperatingStatus, { message: 'Trạng thái vận hành không hợp lệ' })
  @IsOptional()
  status?: OperatingStatus;

  @IsOptional()
  @IsDateString({}, { message: 'pausedUntil phải đúng định dạng ISO 8601' })
  pausedUntil?: string;

  @IsBoolean({ message: 'Cờ chia sẻ vị trí phải là boolean' })
  @IsOptional()
  locationSharingEnabled?: boolean;

  @IsNumber({}, { message: 'Vĩ độ phải là số' })
  @Type(() => Number)
  @IsOptional()
  latitude?: number;

  @IsNumber({}, { message: 'Kinh độ phải là số' })
  @Type(() => Number)
  @IsOptional()
  longitude?: number;

  @IsNumber({}, { message: 'Độ chính xác (mét) phải là số' })
  @Type(() => Number)
  @IsOptional()
  accuracyM?: number;

  @IsNumber({}, { message: 'Góc hướng di chuyển (bearing) phải là số' })
  @Type(() => Number)
  @IsOptional()
  bearing?: number;

  @IsNumber({}, { message: 'Vận tốc (km/h) phải là số' })
  @Type(() => Number)
  @IsOptional()
  speedKmH?: number;
}

/**
 * DTO Admin dùng khi từ chối một service đang pending (không có revision).
 * rejectionReason bắt buộc khi gọi endpoint reject.
 */
export class ReviewServiceDto {
  @IsString({ message: 'Ly do tu choi phai la chuoi ky tu' })
  @IsNotEmpty({ message: 'Ly do tu choi khong duoc de trong' })
  @MaxLength(1000, { message: 'Ly do tu choi toi da 1000 ky tu' })
  rejectionReason: string;
}

/**
 * DTO Admin dùng khi đình chỉ dịch vụ vi phạm chính sách (POST /admin/services/:id/suspend).
 */
export class SuspendServiceDto {
  @IsString({ message: 'Lý do đình chỉ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Lý do đình chỉ không được để trống' })
  @MaxLength(1000, { message: 'Lý do đình chỉ tối đa 1000 ký tự' })
  suspensionReason: string;

  @IsOptional()
  suspendedUntil?: Date | string;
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

  @IsString({ message: 'Địa chỉ cơ sở dịch vụ không được để trống' })
  @IsNotEmpty({ message: 'Vui lòng nhập địa chỉ cơ sở' })
  address: string;

  @IsNumber({}, { message: 'Vĩ độ (latitude) phải là số' })
  @IsNotEmpty({ message: 'Vĩ độ (latitude) không được để trống' })
  @Type(() => Number)
  latitude: number;

  @IsNumber({}, { message: 'Kinh độ (longitude) phải là số' })
  @IsNotEmpty({ message: 'Kinh độ (longitude) không được để trống' })
  @Type(() => Number)
  longitude: number;

  /**
   * UUID của service_type — cách chính thức để chọn loại hình dịch vụ.
   * Nếu không có, dùng serviceTypeSlug để tra cứu.
   */
  @IsUUID('4', { message: 'serviceTypeId không hợp lệ' })
  @IsOptional()
  serviceTypeId?: string;

  /**
   * Slug loại hình dịch vụ con — dùng khi client chưa có UUID.
   * Ví dụ: 'xe-om', 'ca-phe', 'tiem-toc'.
   */
  @IsString({ message: 'Vui lòng chọn loại hình dịch vụ cụ thể' })
  @IsOptional()
  serviceTypeSlug?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  phone?: string;

  @IsString()
  @MaxLength(255, { message: 'Website tối đa 255 ký tự' })
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  // backgroundUrl thay thế coverImageUrl cũ
  @IsString()
  @IsOptional()
  backgroundUrl?: string;

  /** Alias tương thích ngược với client cũ gửi coverImageUrl */
  @IsString()
  @IsOptional()
  coverImageUrl?: string;

  /** UUID của danh mục dịch vụ cha (tùy chọn) */
  @IsString()
  @IsOptional()
  categoryId?: string;

  /** Loại địa điểm: 'fixed' (cố định) hoặc 'mobile' (lưu động) */
  @IsString()
  @IsOptional()
  locationType?: string;

  /** Cấu hình module dịch vụ bổ trợ (tùy chọn) */
  @IsOptional()
  @IsObject()
  connectionDetails?: Record<string, unknown>;

  @IsOptional()
  serviceConfig?: Record<string, any>;
}

/**
 * DTO Quét dịch vụ lân cận theo bán kính không gian (GET /services/nearby).
 */
export class NearbyServicesDto {
  @IsNumber({}, { message: 'Vĩ độ (lat) phải là số' })
  @Type(() => Number)
  @Min(-90)
  @Max(90)
  lat: number;

  @IsNumber({}, { message: 'Kinh độ (lng) phải là số' })
  @Type(() => Number)
  @Min(-180)
  @Max(180)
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
  radius?: number;

  @IsString()
  @IsOptional()
  includeOffline?: string;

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

/**
 * DTO Provider dùng khi truy vấn danh sách dịch vụ của mình (GET /services/my).
 */
export class GetMyServicesDto {
  @IsEnum(ApprovalStatus, { message: 'Trạng thái kiểm duyệt không hợp lệ' })
  @IsOptional()
  approvalStatus?: ApprovalStatus;

  @IsEnum(OperatingStatus, { message: 'Trạng thái vận hành không hợp lệ' })
  @IsOptional()
  operatingStatus?: OperatingStatus;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}

