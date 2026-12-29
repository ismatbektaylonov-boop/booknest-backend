import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { InventoryAccessService } from './inventory-access.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [InventoryAccessService],
  exports: [InventoryAccessService],
})
export class InventoryModule {}
