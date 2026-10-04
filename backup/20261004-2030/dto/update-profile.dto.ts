import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateProfileDto {
  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @MinLength(2, { message: 'Họ và tên phải có tối thiểu 2 ký tự' })
  @MaxLength(100, { message: 'Họ và tên tối đa 100 ký tự' })
  @IsOptional()
  fullName?: string;

  @IsString({ message: 'Ảnh đại diện phải là chuỗi ký tự' })
  @IsOptional()
  avatarUrl?: string;

  @IsString({ message: 'Ảnh bìa phải là chuỗi ký tự' })
  @IsOptional()
  backgroundUrl?: string;

  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  @IsOptional()
  phone?: string;

  @IsString({ message: 'Giới tính phải là chuỗi ký tự' })
  @MaxLength(20, { message: 'Giới tính tối đa 20 ký tự' })
  @IsOptional()
  gender?: string;

  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Địa chỉ tối đa 500 ký tự' })
  @IsOptional()
  address?: string;
}
