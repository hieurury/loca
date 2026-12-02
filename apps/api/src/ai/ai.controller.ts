import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy.js';
import { AiAgentService } from './ai-agent.service.js';
import { AiChatRequestDto } from './ai.dto.js';
import type { AiChatResponse, AiStreamEvent } from './graph/index.js';
import { AiRateLimitGuard } from './guards/ai-rate-limit.guard.js';

@ApiTags('ai')
@Controller('ai')
@UseGuards(OptionalJwtAuthGuard, AiRateLimitGuard)
export class AiController {
  constructor(
    @Inject(AiAgentService) private readonly aiAgentService: AiAgentService,
  ) {}

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Hỏi Trợ lý AI LOCA (trả về JSON hoàn chỉnh kèm lịch trình & tham chiếu đã kiểm chứng)',
  })
  @ApiResponse({ status: 200, description: 'Phản hồi AI đã kiểm chứng.' })
  @ApiResponse({ status: 429, description: 'Vượt quá giới hạn tần suất.' })
  @ApiResponse({ status: 503, description: 'AI đang tắt hoặc tạm quá tải.' })
  async chat(
    @Body() dto: AiChatRequestDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AiChatResponse> {
    const abortController = new AbortController();
    const onClose = () => {
      if (!res?.writableFinished) {
        abortController.abort();
      }
    };
    res?.on?.('close', onClose);
    res?.on?.('error', onClose);

    try {
      return await this.aiAgentService.chat(dto, user, abortController.signal);
    } finally {
      res?.off?.('close', onClose);
      res?.off?.('error', onClose);
    }
  }

  @Post('chat/stream')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Hỏi Trợ lý AI LOCA dạng SSE streaming (status, delta, structured, done, error)',
  })
  @ApiResponse({ status: 200, description: 'Luồng SSE text/event-stream.' })
  @ApiResponse({ status: 429, description: 'Vượt quá giới hạn tần suất.' })
  @ApiResponse({ status: 503, description: 'AI đang tắt hoặc chưa sẵn sàng.' })
  async streamChat(
    @Body() dto: AiChatRequestDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.aiAgentService.isEnabled()) {
      throw new ServiceUnavailableException({
        code: 'AI_DISABLED',
        message: 'Tính năng Trợ lý LOCA hiện đang tạm tắt trên máy chủ.',
      });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    const onClose = () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    };
    res.on('close', onClose);
    res.on('error', onClose);

    const writeEvent = (ev: AiStreamEvent) => {
      if (
        res.writableEnded ||
        res.destroyed ||
        abortController.signal.aborted
      ) {
        return;
      }
      try {
        res.write(`event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`);
      } catch {
        abortController.abort();
      }
    };

    try {
      await this.aiAgentService.streamChat(
        dto,
        user,
        writeEvent,
        abortController.signal,
      );
    } catch {
      writeEvent({
        event: 'error',
        data: {
          code: 'INTERNAL_ERROR',
          message:
            'Trợ lý LOCA hiện gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
          retryable: true,
        },
      });
    } finally {
      res.off?.('close', onClose);
      res.off?.('error', onClose);
      if (!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch {
          // Ignore socket end error when client disconnected early.
        }
      }
    }
  }
}
