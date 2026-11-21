import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    description: 'Địa chỉ email yêu cầu đặt lại mật khẩu',
    example: 'user@loca.vn',
  })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @ApiProperty({
    description: 'Mã số OTP xác thực đặt lại mật khẩu gồm 6 chữ số',
    example: '654321',
  })
  @IsString({ message: 'Mã xác thực phải là chuỗi ký tự' })
  @Matches(/^[0-9]{6}$/, { message: 'Mã xác thực phải gồm đúng 6 chữ số' })
  @IsNotEmpty({ message: 'Mã xác thực không được để trống' })
  code: string;

  @ApiProperty({
    description: 'Mật khẩu mới thay thế (tối thiểu 6 ký tự)',
    example: 'LocaNew@2026',
    minLength: 6,
  })
  @IsString({ message: 'Mật khẩu mới phải là chuỗi ký tự' })
  @MinLength(6, { message: 'Mật khẩu mới phải có tối thiểu 6 ký tự' })
  @IsNotEmpty({ message: 'Mật khẩu mới không được để trống' })
  newPassword: string;
}
