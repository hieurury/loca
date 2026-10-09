import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { HealthService, type PingResult } from './health.service.js';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('ping')
  getPing(): PingResult {
    return this.healthService.getPing();
  }
}
