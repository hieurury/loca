import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { UserEntity } from './entities/user.entity.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService)
    private readonly authService: AuthService,
  ) {}

  /**
   * Đăng ký tài khoản người dùng mới
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Đăng ký tài khoản người dùng mới',
    description: 'Tạo bản ghi USER, USER_SECURITY (băm mật khẩu bằng Bcrypt), USER_PROFILE ban đầu. Hỗ trợ kích hoạt ngay nếu REQUIRE_EMAIL_VERIFICATION=false.',
  })
  @ApiResponse({ status: 201, description: 'Đăng ký thành công, trả về thông tin người dùng và tokens (nếu đã kích hoạt).' })
  @ApiResponse({ status: 400, description: 'Dữ liệu đầu vào không hợp lệ hoặc email/sđt đã tồn tại.' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  /**
   * Đăng nhập người dùng bằng email
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập tài khoản bằng email',
    description: 'Xác thực tài khoản bằng địa chỉ email kết hợp mật khẩu. Kiểm tra khóa tài khoản (failed_login_count, locked_until). Cấp cặp Access Token (JWT 15m) và Refresh Token (7 ngày).',
  })
  @ApiResponse({ status: 200, description: 'Đăng nhập thành công, trả về accessToken, refreshToken và user profile.' })
  @ApiResponse({ status: 401, description: 'Email hoặc mật khẩu không chính xác.' })
  @ApiResponse({ status: 403, description: 'Tài khoản chưa được kích hoạt hoặc đang bị khóa.' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    if (!dto.deviceInfo) {
      dto.deviceInfo = req.headers['user-agent'] || undefined;
    }
    return this.authService.login(dto);
  }

  /**
   * Xoay vòng Refresh Token nhận Access Token mới
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cấp mới Access Token bằng Refresh Token (Token Rotation)',
    description: 'Kiểm tra tính hợp lệ và thời hạn của Refresh Token trong DB, thu hồi token cũ và sinh cặp Access Token & Refresh Token mới.',
  })
  @ApiResponse({ status: 200, description: 'Cấp mới token thành công.' })
  @ApiResponse({ status: 401, description: 'Refresh token không hợp lệ hoặc đã hết hạn/bị thu hồi.' })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    const deviceInfo = req.headers['user-agent'] || undefined;
    return this.authService.refreshToken(dto, deviceInfo);
  }

  /**
   * Đăng xuất và thu hồi Refresh Token
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng xuất tài khoản',
    description: 'Đánh dấu thu hồi (revoked = true) chuỗi Refresh Token trong cơ sở dữ liệu để ngăn tái sử dụng.',
  })
  @ApiResponse({ status: 200, description: 'Đăng xuất thành công.' })
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  /**
   * Lấy thông tin cá nhân của người dùng hiện tại (Yêu cầu JWT Token)
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Lấy thông tin hồ sơ người dùng hiện tại',
    description: 'Yêu cầu Bearer JWT Access Token trong header Authorization. Trả về thông tin chi tiết tài khoản (USER), hồ sơ (USER_PROFILE), và dịch vụ do người dùng sở hữu (nếu có).',
  })
  @ApiResponse({ status: 200, description: 'Lấy hồ sơ thành công.' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập hoặc Bearer Token không hợp lệ/hết hạn.' })
  async getMe(@CurrentUser() user: UserEntity) {
    return this.authService.getProfile(user.id);
  }

  /**
   * Cập nhật thông tin hồ sơ người dùng (USER_PROFILE)
   */
  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Cập nhật hồ sơ cá nhân',
    description: 'Cho phép người dùng chỉnh sửa thông tin hiển thị cá nhân (họ tên, ảnh đại diện, ảnh bìa, số điện thoại, giới tính).',
  })
  @ApiResponse({ status: 200, description: 'Cập nhật hồ sơ thành công.' })
  @ApiResponse({ status: 400, description: 'Dữ liệu cập nhật không hợp lệ.' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập hoặc Bearer Token không hợp lệ.' })
  async updateProfile(
    @CurrentUser() user: UserEntity,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user.id, dto);
  }

  /**
   * Đổi mật khẩu tài khoản (USER_SECURITY)
   */
  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Đổi mật khẩu tài khoản',
    description: 'Xác thực mật khẩu hiện tại, sau đó cập nhật mật khẩu mới (băm Bcrypt) và vô hiệu hóa toàn bộ Refresh Token cũ để bảo mật.',
  })
  @ApiResponse({ status: 200, description: 'Đổi mật khẩu thành công.' })
  @ApiResponse({ status: 400, description: 'Mật khẩu hiện tại không chính xác hoặc mật khẩu mới không hợp lệ.' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập.' })
  async changePassword(
    @CurrentUser() user: UserEntity,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  /**
   * Kích hoạt xác thực email
   */
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xác thực địa chỉ email',
    description: 'Kiểm tra mã xác thực email (VERIFICATION_TOKEN). Nếu hợp lệ, cập nhật trạng thái người dùng thành ACTIVE và ghi nhận email_verified_at.',
  })
  @ApiResponse({ status: 200, description: 'Xác thực email thành công, tài khoản đã được kích hoạt.' })
  @ApiResponse({ status: 400, description: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  /**
   * Yêu cầu mã khôi phục mật khẩu
   */
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Yêu cầu đặt lại mật khẩu (Quên mật khẩu)',
    description: 'Tạo mã OTP hoặc token đặt lại mật khẩu và gửi qua email người dùng (hoặc lưu vào verification_tokens).',
  })
  @ApiResponse({ status: 200, description: 'Đã gửi mã khôi phục mật khẩu qua email.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy tài khoản với email này.' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  /**
   * Đặt lại mật khẩu mới
   */
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xác nhận đặt lại mật khẩu mới',
    description: 'Xác minh mã khôi phục và cập nhật mật khẩu mới cho người dùng, đồng thời thu hồi mọi phiên đăng nhập cũ.',
  })
  @ApiResponse({ status: 200, description: 'Đặt lại mật khẩu thành công, có thể đăng nhập bằng mật khẩu mới.' })
  @ApiResponse({ status: 400, description: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}
