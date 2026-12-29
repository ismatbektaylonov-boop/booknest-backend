import {
  CatalogTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import {
  Field,
  Float,
  ID,
  InputType,
  Int,
  OmitType,
  PartialType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CatalogListInput,
  trimmed,
  uppercased,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import { HotelImageInput } from '../hotel/hotel.dto.js';
import {
  MAX_HOTEL_AMENITIES,
  MAX_HOTEL_IMAGES,
} from '../hotel/hotel.validation.js';
import { MinorUnitAmount } from './minor-unit-amount.scalar.js';
import { ROOM_CURRENCIES } from './room-currencies.js';
import { BedType, RoomTypeSort, RoomTypeStatus } from './room-type.enums.js';
import { MAX_GUESTS } from './room-type.validation.js';

@InputType()
export class RoomBedInput {
  @Field(() => BedType)
  @IsEnum(BedType)
  bedType!: BedType;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(20)
  quantity!: number;
}

@InputType()
export class CreateRoomTypeInput {
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @Field(() => ID)
  @IsMongoId()
  hotelId!: string;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 120)
  roomTypeName!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 4000)
  roomDescription?: string | null;

  @Field(() => Float)
  @IsNumber()
  @Min(1)
  @Max(10000)
  roomSize!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  roomMaxAdults!: number;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  @Max(MAX_GUESTS - 1)
  roomMaxChildren!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  roomMaxGuests!: number;

  @Field(() => [RoomBedInput])
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(Object.keys(BedType).length)
  @ArrayUnique((bed: RoomBedInput | undefined) => bed?.bedType)
  @ValidateNested({ each: true })
  @Type(() => RoomBedInput)
  roomBeds!: RoomBedInput[];

  @Field(() => MinorUnitAmount)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  roomBasePrice!: number;

  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @IsIn(ROOM_CURRENCIES)
  roomCurrency?: string;

  @Field(() => [HotelImageInput], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMaxSize(MAX_HOTEL_IMAGES)
  @ValidateNested({ each: true })
  @Type(() => HotelImageInput)
  roomImages?: HotelImageInput[];

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMaxSize(MAX_HOTEL_AMENITIES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  roomAmenities?: string[];
}

@InputType()
export class UpdateRoomTypeInput extends PartialType(
  OmitType(CreateRoomTypeInput, ['hotelId'] as const),
  { skipNullProperties: false },
) {}

@InputType()
export class RoomTypeListInput extends OmitType(CatalogListInput, [
  'sort',
] as const) {
  @Field(() => RoomTypeSort, { nullable: true })
  @whenDefined
  @IsEnum(RoomTypeSort)
  sort?: RoomTypeSort;

  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @IsIn(ROOM_CURRENCIES)
  currency?: string;

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  adults?: number;

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(0)
  @Max(MAX_GUESTS - 1)
  children?: number;

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  guests?: number;

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HOTEL_AMENITIES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  amenityIds?: string[];
}

@InputType()
export class ManagedRoomTypeListInput extends RoomTypeListInput {
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  hotelId?: string;

  @Field(() => RoomTypeStatus, { nullable: true })
  @whenDefined
  @IsEnum(RoomTypeStatus)
  status?: RoomTypeStatus;
}
