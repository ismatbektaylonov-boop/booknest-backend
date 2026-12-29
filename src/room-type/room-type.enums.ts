import { registerEnumType } from '@nestjs/graphql';

export enum RoomTypeStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum BedType {
  SINGLE = 'SINGLE',
  TWIN = 'TWIN',
  DOUBLE = 'DOUBLE',
  QUEEN = 'QUEEN',
  KING = 'KING',
  SOFA_BED = 'SOFA_BED',
  BUNK_BED = 'BUNK_BED',
}

export enum RoomTypeSort {
  NAME_ASC = 'NAME_ASC',
  NAME_DESC = 'NAME_DESC',
  PRICE_ASC = 'PRICE_ASC',
  PRICE_DESC = 'PRICE_DESC',
}

registerEnumType(RoomTypeStatus, { name: 'RoomTypeStatus' });
registerEnumType(BedType, { name: 'BedType' });
registerEnumType(RoomTypeSort, { name: 'RoomTypeSort' });
