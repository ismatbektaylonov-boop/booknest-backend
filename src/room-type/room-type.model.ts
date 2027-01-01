import { CatalogTranslations } from '../i18n/translation.model.js';
import { Field, Float, ID, Int, ObjectType } from '@nestjs/graphql';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';
import { HotelImage } from '../hotel/hotel.model.js';
import { MinorUnitAmount } from './minor-unit-amount.scalar.js';
import { BedType, RoomTypeStatus } from './room-type.enums.js';

@ObjectType()
class RoomBed {
  @Field(() => BedType) bedType!: BedType;
  @Field(() => Int) quantity!: number;
}

@ObjectType()
export class RoomType extends CatalogRecord {
  @Field(() => ID) hotelId!: string;
  @Field() roomTypeName!: string;
  @Field() roomTypeSlug!: string;
  @Field(() => String, { nullable: true }) roomDescription?: string | null;
  @Field(() => Float) roomSize!: number;
  @Field(() => Int) roomMaxAdults!: number;
  @Field(() => Int) roomMaxChildren!: number;
  @Field(() => Int) roomMaxGuests!: number;
  @Field(() => [RoomBed]) roomBeds!: RoomBed[];
  @Field(() => MinorUnitAmount) roomBasePrice!: number;
  @Field() isDemo!: boolean;
  @Field() roomCurrency!: string;
  @Field(() => Int) roomCurrencyMinorUnits!: number;
  @Field(() => [HotelImage]) roomImages!: HotelImage[];
  @Field(() => [ID]) roomAmenities!: string[];
  @Field(() => RoomTypeStatus) roomStatus!: RoomTypeStatus;
}

@ObjectType()
class RoomInventoryCounts {
  @Field(() => Int) active!: number;
  @Field(() => Int) maintenance!: number;
  @Field(() => Int) outOfService!: number;
  @Field(() => Int) archived!: number;
  @Field(() => Int) total!: number;
}

@ObjectType()
export class ManagedRoomType extends RoomType {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
  @Field(() => RoomInventoryCounts) inventory!: RoomInventoryCounts;
}

@ObjectType()
export class RoomTypePage extends CatalogPage {
  @Field(() => [RoomType]) items!: RoomType[];
}

@ObjectType()
export class ManagedRoomTypePage extends CatalogPage {
  @Field(() => [ManagedRoomType]) items!: ManagedRoomType[];
}
