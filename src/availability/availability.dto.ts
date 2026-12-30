import {
  Field,
  ID,
  InputType,
  Int,
  IntersectionType,
  OmitType,
} from '@nestjs/graphql';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  CatalogListInput,
  trimmed,
  uppercased,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import { MinorUnitAmount } from '../room-type/minor-unit-amount.scalar.js';
import { ROOM_CURRENCIES } from '../room-type/room-currencies.js';
import {
  MAX_GROUP_CHILDREN,
  MAX_GROUP_SIZE,
  MAX_ROOMS,
} from './availability.criteria.js';

@InputType({ isAbstract: true })
export class GuestInput {
  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(MAX_GROUP_SIZE)
  adults!: number;

  @Field(() => Int, { defaultValue: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_GROUP_CHILDREN)
  children = 0;

  @Field(() => Int, { defaultValue: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_ROOMS)
  rooms = 1;
}

@InputType({ isAbstract: true })
export class OfferFiltersInput extends GuestInput {
  @Field(() => String, { nullable: true })
  @whenDefined
  @IsString()
  @Length(10, 10)
  checkIn?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @IsString()
  @Length(10, 10)
  checkOut?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @IsIn(ROOM_CURRENCIES)
  currency?: string;

  @Field(() => MinorUnitAmount, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minPrice?: number;

  @Field(() => MinorUnitAmount, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxPrice?: number;

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  roomAmenityIds?: string[];
}

@InputType({ isAbstract: true })
class DatedHotelOfferInput extends OmitType(OfferFiltersInput, [
  'checkIn',
  'checkOut',
]) {
  @Field()
  @trimmed
  @IsString()
  @Length(1, 180)
  hotelSlug!: string;

  @Field()
  @IsString()
  @Length(10, 10)
  checkIn!: string;

  @Field()
  @IsString()
  @Length(10, 10)
  checkOut!: string;
}

@InputType()
export class AvailableRoomTypesInput extends IntersectionType(
  DatedHotelOfferInput,
  OmitType(CatalogListInput, ['search', 'sort']),
) {}

@InputType()
export class CheckRoomAvailabilityInput extends DatedHotelOfferInput {
  @Field()
  @trimmed
  @IsString()
  @Length(1, 180)
  roomTypeSlug!: string;
}
