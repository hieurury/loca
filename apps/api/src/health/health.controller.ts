import { Controller, Get } from '@nestjs/common';
import { HealthService, type PingResult } from './health.service.js';

@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('ping')
  getPing(): PingResult {
    return this.healthService.getPing();
  }
}
