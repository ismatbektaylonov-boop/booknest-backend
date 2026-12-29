import { registerEnumType } from '@nestjs/graphql';

export enum RoomStatus {
  ACTIVE = 'ACTIVE',
  MAINTENANCE = 'MAINTENANCE',
  OUT_OF_SERVICE = 'OUT_OF_SERVICE',
  ARCHIVED = 'ARCHIVED',
}

registerEnumType(RoomStatus, { name: 'RoomStatus' });
