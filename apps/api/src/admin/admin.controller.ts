import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Inject,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AdminService } from './admin.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import { OperatingStatus } from '../services/enums/services.enums.js';
import {
  AdminQueryServicesDto,
  AdminQueryUsersDto,
  AdminRejectServiceDto,
  AdminSuspendServiceDto,
} from './dto/admin.dto.js';

@Controller('api/v1/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(
    @Inject(AdminService)
    private readonly adminService: AdminService,
  ) {}

  /**
   * GET /api/v1/admin/stats
   * Thống kê tổng quan cho Dashboard Admin từ CSDL thực tế
   */
  @Get('stats')
  @HttpCode(HttpStatus.OK)
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  /**
   * GET /api/v1/admin/dashboard/stats
   * Alias cho /stats
   */
  @Get('dashboard/stats')
  @HttpCode(HttpStatus.OK)
  async getDashboardStatsAlias() {
    return this.adminService.getDashboardStats();
  }

  /**
   * GET /api/v1/admin/services
   * Lấy danh sách dịch vụ thực tế (phân trang, lọc, tìm kiếm)
   */
  @Get('services')
  @HttpCode(HttpStatus.OK)
  async getServices(@Query() dto: AdminQueryServicesDto) {
    return this.adminService.getServices(dto);
  }

  /**
   * GET /api/v1/admin/services/:id
   * Lấy chi tiết dịch vụ thực tế
   */
  @Get('services/:id')
  @HttpCode(HttpStatus.OK)
  async getServiceById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getServiceById(id);
  }

  /**
   * GET /api/v1/admin/services/:id/moderation-events
   * Lấy lịch sử kiểm duyệt của dịch vụ
   */
  @Get('services/:id/moderation-events')
  @HttpCode(HttpStatus.OK)
  async getModerationEvents(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getModerationEvents(id);
  }

  /**
   * POST /api/v1/admin/services/:id/approve
   * Admin duyệt dịch vụ
   */
  @Post('services/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.approveService(id, admin.id);
  }

  /**
   * POST /api/v1/admin/services/:id/reject
   * Admin từ chối dịch vụ kèm lý do
   */
  @Post('services/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminRejectServiceDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.rejectService(id, admin.id, dto);
  }

  /**
   * POST /api/v1/admin/services/:id/suspend
   * Admin đình chỉ dịch vụ vi phạm chính sách
   */
  @Post('services/:id/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminSuspendServiceDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.suspendService(id, admin.id, dto.reason, dto.suspendedUntil);
  }

  /**
   * POST /api/v1/admin/services/:id/unsuspend
   * Admin mở lại dịch vụ sau khi đình chỉ
   */
  @Post('services/:id/unsuspend')
  @HttpCode(HttpStatus.OK)
  async unsuspendService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.unsuspendService(id, admin.id);
  }

  /**
   * DELETE /api/v1/admin/services/:id
   * Admin xóa dịch vụ (soft delete)
   */
  @Delete('services/:id')
  @HttpCode(HttpStatus.OK)
  async deleteService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    await this.adminService.deleteService(id, admin.id);
    return { message: 'Đã xóa dịch vụ thành công' };
  }

  /**
   * PATCH /api/v1/admin/services/:id/status
   * Admin cập nhật trạng thái vận hành của dịch vụ (available / inactive / busy)
   */
  @Patch('services/:id/status')
  @HttpCode(HttpStatus.OK)
  async updateServiceStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: OperatingStatus,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.updateOperatingStatus(id, admin.id, status);
  }

  /**
   * GET /api/v1/admin/users
   * Lấy danh sách người dùng thực tế (phân trang, lọc, tìm kiếm)
   */
  @Get('users')
  @HttpCode(HttpStatus.OK)
  async getUsers(@Query() dto: AdminQueryUsersDto) {
    return this.adminService.getUsers(dto);
  }

  /**
   * GET /api/v1/admin/users/:id
   * Lấy chi tiết người dùng thực tế
   */
  @Get('users/:id')
  @HttpCode(HttpStatus.OK)
  async getUserById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserById(id);
  }

  /**
   * PATCH /api/v1/admin/users/:id/lock
   * Khóa tài khoản người dùng
   */
  @Patch('users/:id/lock')
  @HttpCode(HttpStatus.OK)
  async lockUser(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.lockUser(id, admin.id);
  }

  /**
   * PATCH /api/v1/admin/users/:id/unlock
   * Mở khóa tài khoản người dùng
   */
  @Patch('users/:id/unlock')
  @HttpCode(HttpStatus.OK)
  async unlockUser(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.unlockUser(id, admin.id);
  }
}
