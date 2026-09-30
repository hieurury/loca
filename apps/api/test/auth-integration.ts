import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

async function runTests() {
  console.log('🚀 Khởi động NestJS Test Application...');
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const testPort = 3099;
  await app.listen(testPort);
  const baseUrl = `http://localhost:${testPort}`;
  console.log(`✅ Server test đang chạy tại: ${baseUrl}\n`);

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, message: string) {
    totalTests++;
    if (condition) {
      console.log(`  ✓ ${message}`);
      passedTests++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      process.exitCode = 1;
    }
  }

  const timestamp = Date.now();
  const testEmail = `testuser_${timestamp}@loca.vn`;
  const testPhone = `09${Math.floor(10000000 + Math.random() * 90000000)}`;
  const testPassword = 'SecurePassword123!';
  const testFullName = 'Lê Văn Kiểm Thử';

  let accessToken = '';
  let refreshToken = '';

  try {
    // ==========================================
    // 1. TEST ĐĂNG KÝ (REGISTER)
    // ==========================================
    console.log('--- TEST 1: ĐĂNG KÝ TÀI KHOẢN MỚI ---');
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        phone: testPhone,
        password: testPassword,
        fullName: testFullName,
      }),
    });

    const regData = await regRes.json();
    assert(regRes.status === 201, `Đăng ký trả về HTTP 201 Created (Nhận: ${regRes.status})`);
    assert(regData.user?.email === testEmail, `Email trả về khớp: ${regData.user?.email}`);
    assert(regData.user?.role === 'customer', `Role khớp: ${regData.user?.role}`);
    assert(regData.user?.passwordHash === undefined, 'passwordHash đã được loại bỏ an toàn');

    // ==========================================
    // 2. TEST ĐĂNG KÝ TRÙNG EMAIL
    // ==========================================
    console.log('\n--- TEST 2: ĐĂNG KÝ TRÙNG EMAIL ---');
    const dupRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: 'AnotherPassword123!',
        fullName: 'Người khác',
      }),
    });
    assert(dupRes.status === 409, `Đăng ký trùng email trả về HTTP 409 Conflict (Nhận: ${dupRes.status})`);

    // ==========================================
    // 3. TEST ĐĂNG NHẬP SAI MẬT KHẨU
    // ==========================================
    console.log('\n--- TEST 3: ĐĂNG NHẬP SAI MẬT KHẨU (DEMO BẢO VỆ BRUTE FORCE) ---');
    const wrongLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testEmail,
        password: 'WrongPassword!',
      }),
    });
    const wrongLoginData = await wrongLoginRes.json();
    assert(wrongLoginRes.status === 401, `Đăng nhập sai mật khẩu trả về HTTP 401 (Nhận: ${wrongLoginRes.status})`);
    assert(wrongLoginData.message?.includes('còn 4 lần thử'), `Báo số lần thử còn lại: ${wrongLoginData.message}`);

    // ==========================================
    // 4. TEST ĐĂNG NHẬP THÀNH CÔNG BẰNG EMAIL
    // ==========================================
    console.log('\n--- TEST 4: ĐĂNG NHẬP THÀNH CÔNG BẰNG EMAIL ---');
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testEmail,
        password: testPassword,
        deviceInfo: 'Vitest / Integration Agent',
      }),
    });

    const loginData = await loginRes.json();
    assert(loginRes.status === 200, `Đăng nhập trả về HTTP 200 OK (Nhận: ${loginRes.status})`);
    assert(!!loginData.accessToken, 'Trả về accessToken JWT');
    assert(!!loginData.refreshToken, 'Trả về refreshToken');
    assert(loginData.user?.fullName === testFullName, `Thông tin user trả về đúng: ${loginData.user?.fullName}`);

    accessToken = loginData.accessToken;
    refreshToken = loginData.refreshToken;

    // ==========================================
    // 5. TEST ĐĂNG NHẬP THÀNH CÔNG BẰNG SỐ ĐIỆN THOẠI
    // ==========================================
    console.log('\n--- TEST 5: ĐĂNG NHẬP THÀNH CÔNG BẰNG SỐ ĐIỆN THOẠI ---');
    const phoneLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testPhone,
        password: testPassword,
      }),
    });
    assert(phoneLoginRes.status === 200, `Đăng nhập bằng phone trả về HTTP 200 OK (Nhận: ${phoneLoginRes.status})`);

    // ==========================================
    // 6. TEST LẤY PROFILE BẰNG ACCESS TOKEN (/auth/me)
    // ==========================================
    console.log('\n--- TEST 6: LẤY THÔNG TIN CÁ NHÂN (/auth/me) ---');
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const meData = await meRes.json();
    assert(meRes.status === 200, `Gọi /auth/me trả về HTTP 200 OK (Nhận: ${meRes.status})`);
    assert(meData.email === testEmail, `Profile email khớp: ${meData.email}`);

    // Test gọi /auth/me không có token
    const noTokenRes = await fetch(`${baseUrl}/auth/me`, { method: 'GET' });
    assert(noTokenRes.status === 401, `Gọi /auth/me không có token bị từ chối HTTP 401 (Nhận: ${noTokenRes.status})`);

    // ==========================================
    // 7. TEST TOKEN ROTATION (/auth/refresh)
    // ==========================================
    console.log('\n--- TEST 7: XOAY VÒNG TOKEN (REFRESH TOKEN ROTATION) ---');
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refreshToken,
      }),
    });
    const refreshData = await refreshRes.json();
    assert(refreshRes.status === 200, `Xoay vòng token trả về HTTP 200 OK (Nhận: ${refreshRes.status})`);
    assert(!!refreshData.accessToken, 'Cấp phát accessToken mới');
    assert(refreshData.refreshToken !== refreshToken, 'Cấp phát refreshToken mới khác token cũ');

    // Thử dùng lại refresh token cũ đã bị thu hồi
    const reuseOldTokenRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refreshToken,
      }),
    });
    assert(reuseOldTokenRes.status === 401, `Dùng lại refresh token cũ bị chặn HTTP 401 (Nhận: ${reuseOldTokenRes.status})`);

    const newRefreshToken = refreshData.refreshToken;

    // ==========================================
    // 8. TEST ĐĂNG XUẤT (LOGOUT)
    // ==========================================
    console.log('\n--- TEST 8: ĐĂNG XUẤT & THU HỒI TOKEN (/auth/logout) ---');
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refreshToken: newRefreshToken,
      }),
    });
    const logoutData = await logoutRes.json();
    assert(logoutRes.status === 200, `Đăng xuất trả về HTTP 200 OK (Nhận: ${logoutRes.status})`);
    assert(logoutData.success === true, 'Đăng xuất thành công');

    // Thử refresh sau khi đã logout
    const postLogoutRefreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refreshToken: newRefreshToken,
      }),
    });
    assert(postLogoutRefreshRes.status === 401, `Dùng refresh token đã logout bị chặn HTTP 401 (Nhận: ${postLogoutRefreshRes.status})`);

    // ==========================================
    // 9. TEST QUÊN & ĐẶT LẠI MẬT KHẨU
    // ==========================================
    console.log('\n--- TEST 9: QUÊN & ĐẶT LẠI MẬT KHẨU (VERIFICATION TOKENS) ---');
    const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
      }),
    });
    const forgotData = await forgotRes.json();
    assert(forgotRes.status === 200, `Yêu cầu quên mật khẩu trả về HTTP 200 OK (Nhận: ${forgotRes.status})`);
    assert(!!forgotData.code, `Mã OTP xác thực được sinh: ${forgotData.code}`);

    const resetPassRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        code: forgotData.code,
        newPassword: 'NewBrandPassword456!',
      }),
    });
    const resetPassData = await resetPassRes.json();
    assert(resetPassRes.status === 200, `Đặt lại mật khẩu trả về HTTP 200 OK (Nhận: ${resetPassRes.status})`);
    assert(resetPassData.success === true, 'Đổi mật khẩu thành công');

    // Đăng nhập lại bằng mật khẩu mới
    const newLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testEmail,
        password: 'NewBrandPassword456!',
      }),
    });
    assert(newLoginRes.status === 200, `Đăng nhập bằng mật khẩu mới thành công HTTP 200 OK (Nhận: ${newLoginRes.status})`);

    console.log(`\n🎉 KẾT QUẢ KIỂM THỬ: ${passedTests}/${totalTests} TESTS ĐÃ VƯỢT QUA!`);
  } finally {
    await app.close();
    console.log('🛑 Đã đóng Test Application.');
  }
}

runTests().catch((err) => {
  console.error('❌ Lỗi kiểm thử:', err);
  process.exit(1);
});
