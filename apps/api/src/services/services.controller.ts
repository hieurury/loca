import type { Response } from 'express';
import { nearbyGeoJSON, nearbyRepresentation, NearbyVaryInterceptor } from './nearby-geojson.js';
import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Inject,
  ParseUUIDPipe,
  Post,
  Delete,
  Headers,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import { ServicesService } from './services.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import { ApiTags } from '@nestjs/swagger';
import {
  UpdateServiceDto,
  UpdateOperatingStatusDto,
  ReviewServiceDto,
  RejectRevisionDto,
  CreateServiceDto,
  NearbyServicesDto,
  SearchServicesDto,
  UpdatePresenceDto,
  GetMyServicesDto,
} from './dto/services.dto.js';

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(
    @Inject(ServicesService)
    private readonly servicesService: ServicesService,
  ) {}

  /**
   * GET /services/categories
   * Lấy danh sách danh mục dịch vụ hoạt động kèm types & modules (Public)
   */
  @Post('presence/heartbeat')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  heartbeat(@CurrentUser() user:UserEntity){return this.servicesService.heartbeat(user.id)}

  @Get('categories')
  @HttpCode(HttpStatus.OK)
  async getCategories() {
    return this.servicesService.getCategories();
  }

  /**
   * GET /services/types
   * Lấy danh sách các loại hình dịch vụ con (tùy chọn lọc theo category) (Public)
   */
  @Get('types')
  @HttpCode(HttpStatus.OK)
  async getServiceTypes(@Query('category') category?: string) {
    return this.servicesService.getServiceTypes(category);
  }

  /**
   * GET /services/nearby
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS (Public)
   */
  @Get('nearby')
  @UseInterceptors(NearbyVaryInterceptor)
  @HttpCode(HttpStatus.OK)
  async getNearbyServices(
    @Query() dto: NearbyServicesDto,
    @Headers('accept') accept: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.vary('Accept');
    const representation = nearbyRepresentation(accept);
    const result = await this.servicesService.getNearbyServices(dto);
    if (representation === 'json') return result;
    const collection = nearbyGeoJSON(result);
    response.type('application/geo+json');
    return collection;
  }

  /**
   * GET /services/search
   * Tìm kiếm toàn văn và lọc dịch vụ (Public)
   */
  @Get('search')
  @HttpCode(HttpStatus.OK)
  async searchServices(@Query() dto: SearchServicesDto) {
    return this.servicesService.searchServices(dto);
  }

  /**
   * POST /services
   * Người dùng đăng ký dịch vụ mới (Yêu cầu đăng nhập)
   */
  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async registerService(
    @Body() dto: CreateServiceDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.createService(user.id, dto);
  }

  /**
   * GET /services/my
   * Lấy danh sách dịch vụ thuộc sở hữu của người dùng hiện tại (Yêu cầu đăng nhập)
   */
  @Get('my')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getMyServices(
    @Query() dto: GetMyServicesDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.getMyServices(user.id, dto);
  }

  /**
   * GET /services/:id
   * Lay thong tin chi tiet dich vu.
   * A4: Dung OptionalJwtAuthGuard de nhan biet user neu da dang nhap.
   * Neu dich vu chua duoc duyet -> chi tra ve cho chu so huu hoac admin.
   * Nguoi la hoac user khac -> 404.
   */
  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: UserEntity,
  ) {
    return this.servicesService.getServiceById(id, user?.id, user?.role);
  }

  /**
   * PATCH /services/:id
   * Chủ dịch vụ cập nhật thông tin dịch vụ (Resource Ownership).
   * - Nếu approval_status = PENDING/REJECTED -> cập nhật trực tiếp.
   * - Nếu approval_status = APPROVED -> tạo/ghi đè revision chờ duyệt.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.updateService(id, user.id, dto);
  }

  /**
   * PATCH /services/:id/status
   * Chủ dịch vụ toggle trạng thái vận hành (AVAILABLE/BUSY/PAUSED/OFFLINE).
   */
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateOperatingStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOperatingStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.updateOperatingStatus(id, user.id, dto);
  }

  /**
   * PATCH /services/:id/operating-status
   * Alias: Bật/Tắt hoạt động kinh doanh của dịch vụ (Owner / Admin)
   */
  @Patch(':id/operating-status')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateOperatingStatusAlias(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOperatingStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.updateOperatingStatus(id, user.id, dto);
  }

  /**
   * PATCH /services/:id/presence
   * Chủ dịch vụ cập nhật trạng thái vận hành & vị trí thời gian thực (live location).
   */
  @Patch(':id/presence')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updatePresence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePresenceDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.updatePresence(id, user.id, dto);
  }

  /**
   * DELETE /services/:id
   * Chủ dịch vụ xóa mềm dịch vụ (soft delete)
   */
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.deleteService(id, user.id);
  }

  /**
   * GET /services/:id/revisions (hoặc /services/:id/profiles)
   * Lấy lịch sử revisions/profiles của dịch vụ.
   * Chủ sở hữu hoặc Admin mới xem được.
   */
  @Get(':id/revisions')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getRevisions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.getRevisions(id, user);
  }

  @Get(':id/profiles')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getProfiles(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.getRevisions(id, user);
  }

  /**
   * DELETE /services/:id/revisions/:revisionId (hoặc /services/:id/profiles/:profileId)
   * Chủ dịch vụ hủy đề xuất chỉnh sửa đang chờ duyệt
   */
  @Delete(':id/revisions/:revisionId')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async cancelRevision(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.cancelRevision(id, revisionId, user.id);
  }

  @Delete(':id/profiles/:profileId')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async cancelProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.cancelRevision(id, profileId, user.id);
  }

  /**
   * POST /services/:id/approve
   * Admin duyệt dịch vụ đang approval_status = 'pending' (không có revision).
   */
  @Post(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async approveService(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.approveService(id, user.id);
  }

  /**
   * POST /services/:id/reject
   * Admin từ chối dịch vụ đang approval_status = 'pending'.
   */
  @Post(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async rejectService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewServiceDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.rejectService(id, user.id, dto);
  }

  /**
   * POST /services/:id/revisions/:revisionId/approve (hoặc /services/:id/profiles/:profileId/approve)
   * Admin duyệt một service_profile/revision đang pending.
   */
  @Post(':id/revisions/:revisionId/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async approveRevision(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.approveRevision(id, revisionId, user.id);
  }

  @Post(':id/profiles/:profileId/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async approveProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.approveRevision(id, profileId, user.id);
  }

  /**
   * POST /services/:id/revisions/:revisionId/reject (hoặc /services/:id/profiles/:profileId/reject)
   * Admin từ chối một service_profile/revision đang pending.
   */
  @Post(':id/revisions/:revisionId/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async rejectRevision(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @Body() dto: RejectRevisionDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.rejectRevision(id, revisionId, user.id, dto);
  }

  @Post(':id/profiles/:profileId/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async rejectProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() dto: RejectRevisionDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.rejectRevision(id, profileId, user.id, dto);
  }
}

