import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { RoomResolver } from './room.resolver.js';
import { RoomService } from './room.service.js';

@Module({
  imports: [DatabaseModule, InventoryModule],
  providers: [RoomResolver, RoomService],
})
export class RoomModule {}
