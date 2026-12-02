import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import {
  AiAgentService,
  type AiAdminStatusResponse,
} from './ai-agent.service.js';
import type { AiAdminAnalyticsResponse } from './ai-usage.service.js';
import { AiAdminReindexDto } from './ai.dto.js';
import type { RagReindexSummary } from './rag/index.js';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('admin/ai')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AiAdminController {
  constructor(
    @Inject(AiAgentService) private readonly aiAgentService: AiAgentService,
  ) {}

  @Get('status')
  @ApiOperation({
    summary:
      'Kiểm tra trạng thái các nguồn LLM, circuit breaker, chỉ mục RAG và cấu hình vận hành AI (không chứa bí mật)',
  })
  getStatus(): Promise<AiAdminStatusResponse> {
    return this.aiAgentService.getStatus();
  }

  @Get('analytics')
  @ApiOperation({
    summary:
      'Thống kê sử dụng Trợ lý AI: lượt hỏi, token tiêu thụ, tần suất theo khung giờ, câu hỏi phổ biến và nhật ký gần đây',
  })
  @ApiQuery({
    name: 'days',
    required: false,
    description: 'Số ngày thống kê gần nhất (1–90, mặc định 14)',
  })
  getAnalytics(
    @Query('days') days?: string,
  ): Promise<AiAdminAnalyticsResponse> {
    return this.aiAgentService.getAnalytics(days ? Number(days) : undefined);
  }

  @Post('reindex')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Đồng bộ lại chỉ mục vector pgvector từ dữ liệu công khai hiện hành của LOCA',
  })
  reindex(@Body() dto: AiAdminReindexDto): Promise<RagReindexSummary> {
    return this.aiAgentService.triggerReindex(dto);
  }
}
