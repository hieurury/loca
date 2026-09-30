import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [UploadController],
})
export class UploadModule {}

