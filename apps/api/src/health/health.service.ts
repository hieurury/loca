import { Injectable } from '@nestjs/common';

export interface PingResult {
  status: string;
  message: string;
  time: string;
}

@Injectable()
export class HealthService {
  getPing(): PingResult {
    return {
      status: 'ok',
      message: 'pong',
      time: new Date().toISOString(),
    };
  }
}
