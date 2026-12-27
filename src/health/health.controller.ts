import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  liveness() { return { status: 'ok' }; }

  @Get('ready')
  async readiness() {
    if (!(await this.database.isReady())) throw new ServiceUnavailableException('Database unavailable');
    return { status: 'ok' };
  }
}
