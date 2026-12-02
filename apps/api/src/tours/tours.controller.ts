import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  CreateTourPlanDto,
  ListTourPlansQueryDto,
  TourCatalogSearchQueryDto,
  type TourCatalogItem,
  type TourPlanDetail,
  type TourPlanSummary,
  UpdateTourPlanDto,
} from './tours.dto.js';
import { ToursService } from './tours.service.js';

@ApiTags('tours')
@Controller('tours')
@UseGuards(JwtAuthGuard)
export class ToursController {
  constructor(
    @Inject(ToursService) private readonly toursService: ToursService,
  ) {}

  @Get('catalog-search')
  @ApiOperation({
    summary:
      'Tìm điểm du lịch và dịch vụ công khai trên LOCA để thêm vào chuyến tham quan',
  })
  searchCatalog(
    @Query() query: TourCatalogSearchQueryDto,
  ): Promise<{ items: TourCatalogItem[] }> {
    return this.toursService.searchCatalog(query);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách chuyến tham quan của tài khoản hiện tại',
  })
  listMine(
    @CurrentUser('id') actorId: string,
    @Query() query: ListTourPlansQueryDto,
  ): Promise<{ items: TourPlanSummary[]; total: number }> {
    return this.toursService.listMine(actorId, query);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Xem chi tiết một chuyến tham quan kèm trạng thái mới nhất của từng điểm dừng',
  })
  @ApiResponse({ status: 200, description: 'Chi tiết chuyến tham quan.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy chuyến tham quan.' })
  getById(
    @CurrentUser('id') actorId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TourPlanDetail> {
    return this.toursService.getById(actorId, id);
  }

  @Post()
  @ApiOperation({
    summary:
      'Lưu chuyến tham quan mới (xác nhận từ Trợ lý AI hoặc tạo thủ công)',
  })
  @ApiResponse({ status: 201, description: 'Đã tạo chuyến tham quan.' })
  create(
    @CurrentUser('id') actorId: string,
    @Body() dto: CreateTourPlanDto,
  ): Promise<TourPlanDetail> {
    return this.toursService.create(actorId, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Chỉnh sửa thông tin hoặc lịch trình chuyến tham quan',
  })
  update(
    @CurrentUser('id') actorId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTourPlanDto,
  ): Promise<TourPlanDetail> {
    return this.toursService.update(actorId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa chuyến tham quan của tài khoản hiện tại' })
  remove(
    @CurrentUser('id') actorId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.toursService.remove(actorId, id);
  }
}
