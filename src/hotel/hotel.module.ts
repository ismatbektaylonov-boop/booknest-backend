import { MediaModule } from '../media/media.module.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HotelResolver } from './hotel.resolver.js';
import { HotelService } from './hotel.service.js';

@Module({
  imports: [DatabaseModule, MediaModule],
  providers: [HotelResolver, HotelService],
})
export class HotelModule {}
