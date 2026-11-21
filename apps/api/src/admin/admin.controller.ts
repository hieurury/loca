import { TrackingGateway } from '../tracking/tracking.gateway.js';
import { interval, map, merge, startWith, takeUntil, timer } from 'rxjs';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import {
  Controller,
  Sse,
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
import { ApiTags } from '@nestjs/swagger';
import {
  AdminQueryServicesDto,
  AdminQueryUsersDto,
  AdminRejectServiceDto,
  AdminSuspendServiceDto,
  UpdateUserRoleDto,
  DeleteUserDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateServiceTypeDto,
  UpdateServiceTypeDto,
  UpdateTypeModuleDto,
} from './dto/admin.dto.js';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(
    @Inject(AdminService)
    private readonly adminService: AdminService,
    @Inject(AdminAnalyticsService) private readonly analytics: AdminAnalyticsService,
    @Inject(TrackingGateway) private readonly tracking: TrackingGateway,
  ) {}

  @Sse('map/events')
  mapEvents() {
    return merge(
      interval(20_000).pipe(startWith(0), map(() => ({ type: 'heartbeat', data: {} }))),
      this.tracking.serviceMapEvents,
    ).pipe(takeUntil(timer(120_000)));
  }

  @Get('audit-logs')
  async getAuditLogs(@Query('page') page?: string, @Query('limit') limit?: string, @Query('action') action?: string, @Query('targetType') targetType?: string) {
    return this.adminService.getAuditLogs(page, limit, action, targetType);
  }

  /**
   * GET /admin/stats
   * Thống kê tổng quan cho Dashboard Admin từ CSDL thực tế
   */
  @Get('analytics')
  async getAnalytics(@Query('scope') scope?: string, @Query('days') days?: string, @Query() query: Record<string,string> = {}) {
    const {source,state,dimension,value,from,to,period,criteria}=query;
    return this.analytics.get(scope, days, Object.fromEntries(Object.entries({source,state,dimension,value,from,to,period,criteria}).filter(([,v])=>v!==undefined)));
  }

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  /**
   * GET /admin/dashboard/stats
   * Alias cho /stats
   */
  @Get('dashboard/stats')
  @HttpCode(HttpStatus.OK)
  async getDashboardStatsAlias() {
    return this.adminService.getDashboardStats();
  }

  /**
   * GET /admin/services
   * Lấy danh sách dịch vụ thực tế (phân trang, lọc, tìm kiếm)
   */
  @Get('services')
  @HttpCode(HttpStatus.OK)
  async getServices(@Query() dto: AdminQueryServicesDto) {
    return this.adminService.getServices(dto);
  }

  /**
   * GET /admin/services/:id
   * Lấy chi tiết dịch vụ thực tế
   */
  @Get('services/:id')
  @HttpCode(HttpStatus.OK)
  async getServiceById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getServiceById(id);
  }

  /**
   * GET /admin/services/:id/moderation-events
   * Lấy lịch sử kiểm duyệt của dịch vụ
   */
  @Get('services/:id/moderation-events')
  @HttpCode(HttpStatus.OK)
  async getModerationEvents(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getModerationEvents(id);
  }

  /**
   * POST /admin/services/:id/approve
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
   * POST /admin/services/:id/reject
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
   * POST /admin/services/:id/suspend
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
   * POST /admin/services/:id/unsuspend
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
   * DELETE /admin/services/:id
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
   * PATCH /admin/services/:id/status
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
   * GET /admin/users
   * Lấy danh sách người dùng thực tế (phân trang, lọc, tìm kiếm)
   */
  @Get('users')
  @HttpCode(HttpStatus.OK)
  async getUsers(@Query() dto: AdminQueryUsersDto) {
    return this.adminService.getUsers(dto);
  }

  /**
   * GET /admin/users/:id
   * Lấy chi tiết người dùng thực tế
   */
  @Get('users/:id')
  @HttpCode(HttpStatus.OK)
  async getUserById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserById(id);
  }

  /**
   * PATCH /admin/users/:id/lock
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
   * PATCH /admin/users/:id/unlock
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

  /**
   * DELETE /admin/users/:id
   * Admin xóa tài khoản người dùng (soft delete)
   */
  @Delete('users/:id')
  @HttpCode(HttpStatus.OK)
  async deleteUser(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
    @Body() dto: DeleteUserDto,
  ) {
    return this.adminService.deleteUser(id, admin.id, dto.reason);
  }

  /**
   * PATCH /admin/users/:id/role
   * Admin cập nhật vai trò người dùng (USER | ADMIN)
   */
  @Patch('users/:id/role')
  @HttpCode(HttpStatus.OK)
  async updateUserRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.updateUserRole(id, admin.id, dto.role, dto.reason, dto.expectedRole);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Service Categories CRUD
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * GET /admin/categories
   * Lấy toàn bộ danh mục dịch vụ kèm loại hình con
   */
  @Get('categories')
  @HttpCode(HttpStatus.OK)
  async getCategories() {
    return this.adminService.getCategories();
  }

  /**
   * GET /admin/categories/:id
   * Lấy chi tiết danh mục
   */
  @Get('categories/:id')
  @HttpCode(HttpStatus.OK)
  async getCategoryById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getCategoryById(id);
  }

  /**
   * POST /admin/categories
   * Tạo danh mục mới
   */
  @Post('categories')
  @HttpCode(HttpStatus.CREATED)
  async createCategory(
    @Body() dto: CreateCategoryDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.createCategory(dto, admin.id);
  }

  /**
   * PATCH /admin/categories/:id
   * Cập nhật danh mục
   */
  @Patch('categories/:id')
  @HttpCode(HttpStatus.OK)
  async updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.updateCategory(id, dto, admin.id);
  }

  /**
   * DELETE /admin/categories/:id
   * Xóa danh mục (chỉ khi không có loại con)
   */
  @Delete('categories/:id')
  @HttpCode(HttpStatus.OK)
  async deleteCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.deleteCategory(id, admin.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Service Types CRUD
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * GET /admin/service-types
   * Lấy danh sách loại hình dịch vụ (tùy chọn lọc theo categoryId)
   */
  @Get('service-types')
  @HttpCode(HttpStatus.OK)
  async getServiceTypes(@Query('categoryId') categoryId?: string) {
    return this.adminService.getServiceTypes(categoryId);
  }

  /**
   * GET /admin/service-types/:id
   * Lấy chi tiết loại hình dịch vụ
   */
  @Patch('service-types/:id/modules/:moduleId')
  async updateTypeModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('moduleId', ParseUUIDPipe) moduleId: string,
    @Body() dto: UpdateTypeModuleDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.updateTypeModule(id, moduleId, dto, admin.id);
  }

  @Get('service-types/:id')
  @HttpCode(HttpStatus.OK)
  async getServiceTypeById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getServiceTypeById(id);
  }

  /**
   * POST /admin/service-types
   * Tạo loại hình dịch vụ mới
   */
  @Post('service-types')
  @HttpCode(HttpStatus.CREATED)
  async createServiceType(
    @Body() dto: CreateServiceTypeDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.createServiceType(dto, admin.id);
  }

  /**
   * PATCH /admin/service-types/:id
   * Cập nhật loại hình dịch vụ
   */
  @Patch('service-types/:id')
  @HttpCode(HttpStatus.OK)
  async updateServiceType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceTypeDto,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.updateServiceType(id, dto, admin.id);
  }

  /**
   * DELETE /admin/service-types/:id
   * Xóa loại hình dịch vụ (chỉ khi không có dịch vụ nào sử dụng)
   */
  @Delete('service-types/:id')
  @HttpCode(HttpStatus.OK)
  async deleteServiceType(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: UserEntity,
  ) {
    return this.adminService.deleteServiceType(id, admin.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Config Modules CRUD
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * GET /admin/config-modules
   * Lấy danh sách toàn bộ module cấu hình
   */
  @Get('config-modules')
  @HttpCode(HttpStatus.OK)
  async getConfigModules() {
    return this.adminService.getConfigModules();
  }

  /**
   * GET /admin/config-modules/:id
   * Lấy chi tiết module cấu hình
   */
  @Get('config-modules/:id')
  @HttpCode(HttpStatus.OK)
  async getConfigModuleById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getConfigModuleById(id);
  }
}
