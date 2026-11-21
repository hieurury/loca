import { expect, it } from 'vitest';
import { validate } from 'class-validator';
import { VerifyEmailDto } from './verify-email.dto.js';
import { ResetPasswordDto } from './reset-password.dto.js';

for (const Dto of [VerifyEmailDto, ResetPasswordDto]) {
  it(`${Dto.name} chỉ chấp nhận OTP sáu chữ số`, async () => {
    for (const code of ['', '12345', '1234567', 'abcdef', ' 123456', 123456]) {
      const dto = Object.assign(new Dto(), { email:'person@example.invalid',code,newPassword:'test-password' });
      expect((await validate(dto)).some(error => error.property === 'code')).toBe(true);
    }
    const dto = Object.assign(new Dto(), { email:'person@example.invalid',code:'012345',newPassword:'test-password' });
    expect(await validate(dto)).toEqual([]);
  });
}
