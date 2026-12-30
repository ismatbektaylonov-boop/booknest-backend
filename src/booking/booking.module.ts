import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { BookingReads } from './booking.reads.js';
import { BookingResolver } from './booking.resolver.js';
import { BookingService } from './booking.service.js';
import { BookingStore } from './booking.store.js';

@Module({
  imports: [DatabaseModule, InventoryModule],
  providers: [BookingResolver, BookingService, BookingReads, BookingStore],
  exports: [BookingService],
})
export class BookingModule {}
