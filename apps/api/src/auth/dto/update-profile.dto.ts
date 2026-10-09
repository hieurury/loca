import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UserGender } from '../enums/auth.enums.js';

export class UpdateProfileDto {
  @ApiPropertyOptional({
    description: 'Họ và tên người dùng (tối thiểu 2 ký tự, tối đa 100 ký tự)',
    example: 'Nguyễn Văn An',
  })
  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @MinLength(2, { message: 'Họ và tên phải có tối thiểu 2 ký tự' })
  @MaxLength(100, { message: 'Họ và tên tối đa 100 ký tự' })
  @IsOptional()
  fullName?: string;

  @ApiPropertyOptional({
    description: 'Đường dẫn ảnh đại diện (URL hoặc đường dẫn tương đối /uploads/...)',
    example: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
  })
  @IsString({ message: 'Ảnh đại diện phải là chuỗi ký tự' })
  @IsOptional()
  avatarUrl?: string;

  @ApiPropertyOptional({
    description: 'Đường dẫn ảnh bìa trang cá nhân',
    example: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=800&q=80',
  })
  @IsString({ message: 'Ảnh bìa phải là chuỗi ký tự' })
  @IsOptional()
  backgroundUrl?: string;

  @ApiPropertyOptional({
    description: 'Số điện thoại liên hệ (10 chữ số)',
    example: '0901234567',
  })
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @Matches(/^[0-9]{10}$/, { message: 'Số điện thoại phải gồm đúng 10 chữ số' })
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    description: 'Giới tính người dùng',
    enum: UserGender,
    example: UserGender.MALE,
  })
  @IsEnum(UserGender, { message: 'Giới tính phải là MALE hoặc FEMALE' })
  @IsOptional()
  gender?: UserGender;
}
