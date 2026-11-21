import {
  IsOptional,
  IsString,
  IsNotEmpty,
  IsEnum,
  IsIn,
  IsInt,
  IsBoolean,
  ValidateIf,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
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
  @IsEnum({pending:'pending'})
  review?: 'pending';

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
  @IsUUID('4')
  categoryId?: string;

  @IsOptional()
  @IsIn(['fixed','mobile'])
  locationType?: string;

  @IsOptional()
  @IsUUID('4')
  serviceTypeId?: string;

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

export class UpdateUserRoleDto {
  @IsEnum(UserRole, { message: 'role không hợp lệ' })
  @IsNotEmpty({ message: 'role không được để trống' })
  role: UserRole;

  @IsOptional()
  @IsEnum(UserRole)
  expectedRole?: UserRole;

  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class DeleteUserDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class CreateCategoryDto {
  @IsString({ message: 'slug phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'slug không được để trống' })
  slug: string;

  @IsString({ message: 'name phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'name không được để trống' })
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class UpdateCategoryDto {
  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class CreateServiceTypeDto {
  @IsUUID('4', { message: 'categoryId phải là UUID hợp lệ' })
  @IsNotEmpty({ message: 'categoryId không được để trống' })
  categoryId: string;

  @IsString({ message: 'slug phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'slug không được để trống' })
  slug: string;

  @IsString({ message: 'name phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'name không được để trống' })
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class UpdateServiceTypeDto {
  @IsUUID('4', { message: 'categoryId phải là UUID hợp lệ' })
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class CreateConfigModuleDto {
  @IsString({ message: 'code phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'code không được để trống' })
  code: string;

  @IsString({ message: 'name phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'name không được để trống' })
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class UpdateConfigModuleDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  sortOrder?: number;
}

export class UpdateTypeModuleDto {
  @IsBoolean()
  isEnabled: boolean;

  @ValidateIf((_object, value) => value !== null)
  @IsBoolean()
  expectedEnabled: boolean | null;

  @IsString()
  @IsNotEmpty()
  reason: string;
}
