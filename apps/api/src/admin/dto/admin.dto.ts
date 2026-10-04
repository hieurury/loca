import { IsOptional, IsString, IsNotEmpty, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApprovalStatus, OperatingStatus } from '../../services/enums/services.enums.js';
import { UserRole, UserStatus } from '../../auth/enums/auth.enums.js';

export class AdminRejectServiceDto {
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Lý do từ chối không được để trống' })
  reason: string;
}

export class AdminSuspendServiceDto {
  @IsString({ message: 'Lý do đình chỉ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Lý do đình chỉ không được để trống' })
  reason: string;

  @IsOptional()
  suspendedUntil?: Date | string;
}

export class AdminQueryServicesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @IsOptional()
  @IsEnum(ApprovalStatus, { message: 'approvalStatus không hợp lệ' })
  approvalStatus?: ApprovalStatus;

  @IsOptional()
  @IsEnum(OperatingStatus, { message: 'operatingStatus không hợp lệ' })
  operatingStatus?: OperatingStatus;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  locationType?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

export class AdminQueryUsersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @IsOptional()
  @IsEnum(UserRole, { message: 'role không hợp lệ' })
  role?: UserRole;

  @IsOptional()
  @IsEnum(UserStatus, { message: 'status không hợp lệ' })
  status?: UserStatus;

  @IsOptional()
  @IsString()
  search?: string;
}
