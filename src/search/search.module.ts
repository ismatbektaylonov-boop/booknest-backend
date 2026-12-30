import { Module } from '@nestjs/common';
import { AvailabilityModule } from '../availability/availability.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { SearchResolver } from './search.resolver.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [DatabaseModule, AvailabilityModule],
  providers: [SearchResolver, SearchService],
})
export class SearchModule {}
