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
} from '@nestjs/common';
import { ServicesService } from './services.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import {
  UpdateServiceDto,
  UpdateOperatingStatusDto,
  ReviewServiceDto,
  RejectRevisionDto,
  CreateServiceDto,
  NearbyServicesDto,
  SearchServicesDto,
} from './dto/services.dto.js';

@Controller('services')
export class ServicesController {
  constructor(
    @Inject(ServicesService)
    private readonly servicesService: ServicesService,
  ) {}

  /**
   * GET /services/categories
   * Lấy danh sách danh mục dịch vụ hoạt động (Public)
   */
  @Get('categories')
  @HttpCode(HttpStatus.OK)
  async getCategories() {
    return this.servicesService.getCategories();
  }

  /**
   * GET /services/nearby
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS (Public)
   */
  @Get('nearby')
  @HttpCode(HttpStatus.OK)
  async getNearbyServices(@Query() dto: NearbyServicesDto) {
    return this.servicesService.getNearbyServices(dto);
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
   * Provider cap nhat thong tin dich vu.
   * Chi chu dich vu moi duoc phep (admin dung endpoint /api/v1/admin/ rieng).
   * - Neu approval_status = pending/rejected -> cap nhat truc tiep.
   * - Neu approval_status = approved -> tao/ghi de revision.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER)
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
   * Provider toggle trang thai van hanh (available/busy/inactive/offline).
   * Chi chu dich vu moi duoc phep (admin dung endpoint /api/v1/admin/ rieng).
   */
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER)
  @HttpCode(HttpStatus.OK)
  async updateOperatingStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOperatingStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.updateOperatingStatus(id, user.id, dto);
  }

  /**
   * GET /services/:id/revisions
   * Lay lich su revisions cua dich vu.
   * Chi chu dich vu (providerId === user.id) hoac admin moi xem duoc.
   * Provider khac nhan 403/404 de khong lo su ton tai.
   */
  @Get(':id/revisions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async getRevisions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.servicesService.getRevisions(id, user);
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
   * POST /services/:id/revisions/:revisionId/approve
   * Admin duyệt một service_revision đang pending.
   * → Copy nội dung từ revision sang services; approval_status KHÔNG đổi.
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

  /**
   * POST /services/:id/revisions/:revisionId/reject
   * Admin từ chối một service_revision đang pending.
   * → KHÔNG đụng nội dung services; ghi rejection_reason vào revision + services.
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
}

