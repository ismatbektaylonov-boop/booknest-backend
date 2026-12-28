import { registerEnumType } from '@nestjs/graphql';

export enum HotelStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum HotelSort {
  NEWEST = 'NEWEST',
  NAME_ASC = 'NAME_ASC',
  NAME_DESC = 'NAME_DESC',
  STARS_ASC = 'STARS_ASC',
  STARS_DESC = 'STARS_DESC',
}

registerEnumType(HotelStatus, { name: 'HotelStatus' });
registerEnumType(HotelSort, { name: 'HotelSort' });
