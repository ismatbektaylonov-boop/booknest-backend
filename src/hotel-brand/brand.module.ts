import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HotelModule } from '../hotel/hotel.module.js';
import { MediaModule } from '../media/media.module.js';
import { HotelBrandResolver } from './brand.resolver.js';
import { HotelBrandService } from './brand.service.js';

@Module({
  imports: [DatabaseModule, HotelModule, MediaModule],
  providers: [HotelBrandResolver, HotelBrandService],
})
export class HotelBrandModule {}
