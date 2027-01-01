import { Field, ID, ObjectType } from '@nestjs/graphql';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';
import { RoomStatus } from './room.enums.js';

@ObjectType()
export class Room extends CatalogRecord {
  @Field(() => ID) hotelId!: string;
  @Field(() => ID) roomTypeId!: string;
  @Field() isDemo!: boolean;
  @Field() roomNumber!: string;
  @Field(() => String, { nullable: true }) roomFloor?: string | null;
  @Field(() => RoomStatus) roomStatus!: RoomStatus;
}

@ObjectType()
export class RoomPage extends CatalogPage {
  @Field(() => [Room]) items!: Room[];
}
