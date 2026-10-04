import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UserGender } from '../enums/auth.enums.js';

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
  @Matches(/^[0-9]{10}$/, { message: 'Số điện thoại phải gồm đúng 10 chữ số' })
  @IsOptional()
  phone?: string;

  @IsEnum(UserGender, { message: 'Giới tính phải là MALE hoặc FEMALE' })
  @IsOptional()
  gender?: UserGender;
}
