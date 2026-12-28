import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AmenityResolver } from './amenity.resolver.js';
import { AmenityService } from './amenity.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [AmenityService, AmenityResolver],
})
export class AmenityModule {}
