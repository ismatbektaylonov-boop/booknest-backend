import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AvailabilityResolver } from './availability.resolver.js';
import { AvailabilityService } from './availability.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [AvailabilityResolver, AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
