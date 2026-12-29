import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MinorUnitAmountScalar } from './minor-unit-amount.scalar.js';
import { RoomTypeResolver } from './room-type.resolver.js';
import { RoomTypeService } from './room-type.service.js';

@Module({
  imports: [DatabaseModule, InventoryModule],
  providers: [RoomTypeResolver, RoomTypeService, MinorUnitAmountScalar],
})
export class RoomTypeModule {}
