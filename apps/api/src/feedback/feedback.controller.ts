import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { FeedbackService } from './feedback.service.js';
@Controller('feedback')
export class FeedbackController {
  constructor(
    @Inject(FeedbackService) private readonly service: FeedbackService,
  ) {}
  @Get('services/:id/reviews') publicReviews(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.publicReviews(id, query);
  }
  @Get('services/:id/reviews/mine') @UseGuards(JwtAuthGuard) ownReview(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.ownReview(actor, id);
  }
  @Post('media') @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 0 } }))
  upload(@CurrentUser('id') actor: string, @Query('purpose') purpose: string, @UploadedFile() file?: Express.Multer.File) {
    return this.service.upload(actor, purpose, file);
  }
  @Get('media/:id') async publicMedia(@Param('id', new ParseUUIDPipe()) id: string, @Res({ passthrough: true }) response: Response) {
    return this.mediaResponse(id, response);
  }
  @Get('media/:id/private') @UseGuards(JwtAuthGuard)
  async privateMedia(@CurrentUser('id') actor: string, @Param('id', new ParseUUIDPipe()) id: string, @Res({ passthrough: true }) response: Response) {
    return this.mediaResponse(id, response, actor);
  }
  private async mediaResponse(id: string, response: Response, actor?: string) {
    const file = await this.service.media(id, actor);
    response.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return new StreamableFile(file.bytes, { type: file.mime_type });
  }
  @Get('forms/:kind/:id') @UseGuards(JwtAuthGuard)
  form(@CurrentUser('id') actor: string, @Param('kind') kind: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.form(actor, kind, id);
  }
  @Get('decisions') @UseGuards(JwtAuthGuard)
  decisions(@CurrentUser('id') actor: string) {
    return this.service.decisions(actor);
  }
  @Get('notifications') @UseGuards(JwtAuthGuard)
  notifications(@CurrentUser('id') actor: string) {
    return this.service.notifications(actor);
  }
  @Get('capabilities')
  @UseGuards(JwtAuthGuard)
  capabilities(@CurrentUser('id') actor: string) {
    return this.service.capabilities(actor);
  }
  @Get('mine') @UseGuards(JwtAuthGuard) mine(
    @CurrentUser('id') actor: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.mine(actor, query);
  }
  @Get('admin') @UseGuards(JwtAuthGuard) admin(
    @CurrentUser('id') actor: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.admin(actor, query);
  }
  @Post('reviews') @UseGuards(JwtAuthGuard) review(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Body() body: unknown,
  ) {
    return this.service.review(actor, key, body);
  }
  @Post('reports') @UseGuards(JwtAuthGuard) report(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Body() body: unknown,
  ) {
    return this.service.report(actor, key, body);
  }
  @Post('reports/:id/actions') @UseGuards(JwtAuthGuard) action(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.service.action(actor, key, id, body);
  }
  @Post('reviews/:id/moderation') @UseGuards(JwtAuthGuard) moderate(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.service.moderate(actor, id, body);
  }
}
