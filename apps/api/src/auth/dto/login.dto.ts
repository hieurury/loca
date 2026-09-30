import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginDto {
  @IsString({ message: 'Thông tin đăng nhập phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập email hoặc số điện thoại' })
  identifier: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  password: string;

  @IsString({ message: 'Thông tin thiết bị phải là chuỗi ký tự' })
  @IsOptional()
  deviceInfo?: string;
}
