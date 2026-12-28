import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HotelResolver } from './hotel.resolver.js';
import { HotelService } from './hotel.service.js';

@Module({ imports: [DatabaseModule], providers: [HotelResolver, HotelService] })
export class HotelModule {}
