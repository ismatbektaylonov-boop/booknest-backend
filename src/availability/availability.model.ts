import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { CatalogPage } from '../common/catalog/catalog.model.js';
import { MinorUnitAmount } from '../room-type/minor-unit-amount.scalar.js';
import { RoomType } from '../room-type/room-type.model.js';

@ObjectType()
export class AvailableRoomAmenity {
  @Field(() => ID) _id!: string;
  @Field() amenityName!: string;
  @Field() amenitySlug!: string;
  @Field(() => String, { nullable: true }) amenityDescription?: string | null;
  @Field(() => String, { nullable: true }) amenityIcon?: string | null;
}

@ObjectType()
export class AvailableRoomOffer {
  @Field(() => RoomType) roomType!: RoomType;
  @Field(() => [AvailableRoomAmenity]) roomAmenities!: AvailableRoomAmenity[];
  @Field(() => MinorUnitAmount) nightlyPrice!: number;
  @Field() currency!: string;
  @Field(() => Int) currencyMinorUnits!: number;
  @Field(() => Int) rooms!: number;
  @Field(() => Int, { nullable: true }) nights!: number | null;
  @Field(() => MinorUnitAmount, { nullable: true }) estimatedTotalPrice!:
    number | null;
}

@ObjectType()
export class AvailableRoomTypePage extends CatalogPage {
  @Field(() => [AvailableRoomOffer]) items!: AvailableRoomOffer[];
}

@ObjectType()
export class RoomAvailability {
  @Field() isDemo!: boolean;
  @Field() available!: boolean;
  @Field() checkIn!: string;
  @Field() checkOut!: string;
  @Field(() => Int) nights!: number;
  @Field(() => Int) rooms!: number;
  @Field() currency!: string;
  @Field(() => MinorUnitAmount, { nullable: true }) nightlyPrice!:
    number | null;
  @Field(() => MinorUnitAmount, { nullable: true }) estimatedTotalPrice!:
    number | null;
}
