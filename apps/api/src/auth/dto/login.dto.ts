import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class LoginDto {
  @ApiProperty({
    description: 'Địa chỉ email đăng nhập của người dùng (chỉ chấp nhận email)',
    example: 'user@loca.vn',
  })
  @Transform(({ obj, value }) => {
    const raw = value ?? obj?.identifier;
    return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
  })
  @IsEmail({}, { message: 'Email đăng nhập không đúng định dạng' })
  @IsNotEmpty({ message: 'Vui lòng nhập địa chỉ email đăng nhập' })
  email: string;

  @ApiProperty({
    description: 'Mật khẩu tài khoản',
    example: 'Loca@2026',
  })
  @IsString({ message: 'Mật khẩu phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  password: string;

  @ApiPropertyOptional({
    description: 'Thông tin trình duyệt / thiết bị người dùng đăng nhập',
    example: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  })
  @IsString({ message: 'Thông tin thiết bị phải là chuỗi ký tự' })
  @IsOptional()
  deviceInfo?: string;

  /**
   * Trường phụ hỗ trợ tương thích ngược nếu client gửi qua trường identifier.
   * Dữ liệu truyền vào vẫn bắt buộc phải là định dạng email hợp lệ.
   */
  @ApiPropertyOptional({
    description: 'Tương thích ngược: email đăng nhập (nếu gửi identifier)',
    example: 'user@loca.vn',
  })
  @IsString({ message: 'Thông tin đăng nhập phải là chuỗi ký tự' })
  @IsOptional()
  identifier?: string;
}
