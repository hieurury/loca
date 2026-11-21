import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({
    description: 'Địa chỉ email cần xác thực',
    example: 'user@loca.vn',
  })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @ApiProperty({
    description: 'Mã OTP kích hoạt gồm 6 chữ số',
    example: '123456',
  })
  @IsString({ message: 'Mã xác thực phải là chuỗi ký tự' })
  @Matches(/^[0-9]{6}$/, { message: 'Mã xác thực phải gồm đúng 6 chữ số' })
  @IsNotEmpty({ message: 'Mã xác thực không được để trống' })
  code: string;
}
