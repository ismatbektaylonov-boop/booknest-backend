import {
  Field,
  ID,
  InputType,
  OmitType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  Max,
  Min,
  IsMongoId,
  IsObject,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { GuestInput } from '../availability/availability.dto.js';
import { DATE_ONLY } from '../availability/availability.criteria.js';
import {
  CatalogListInput,
  trimmed,
  uppercased,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import { MinorUnitAmount } from '../room-type/minor-unit-amount.scalar.js';
import { BookingStatus } from './booking.schema.js';

const referencePattern = /^BN-[A-F0-9]{20}$/;
const personName = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;

@InputType()
class BookingGuestInput {
  @Field()
  @trimmed
  @IsString()
  @Length(1, 80)
  @Matches(personName)
  firstName!: string;
  @Field()
  @trimmed
  @IsString()
  @Length(1, 80)
  @Matches(personName)
  lastName!: string;
  @Field()
  @trimmed
  @IsEmail()
  @Length(3, 254)
  email!: string;
  @Field()
  @trimmed
  @Matches(/^\+[1-9]\d{6,14}$/)
  phone!: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 500)
  specialRequests?: string;
}

@InputType()
export class CreateBookingHoldInput extends GuestInput {
  @Field(() => ID)
  @IsMongoId()
  hotelId!: string;
  @Field(() => ID)
  @IsMongoId()
  roomTypeId!: string;
  @Field()
  @Matches(DATE_ONLY)
  checkIn!: string;
  @Field()
  @Matches(DATE_ONLY)
  checkOut!: string;
  @Field()
  @trimmed
  @Matches(/^[A-Za-z0-9._~-]{16,128}$/)
  idempotencyKey!: string;
  @Field(() => MinorUnitAmount, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedNightlyPrice?: number;
  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @Matches(/^[A-Z]{3}$/)
  expectedCurrency?: string;
  @Field(() => BookingGuestInput)
  @IsObject()
  @ValidateNested()
  @Type(() => BookingGuestInput)
  guestInformation!: BookingGuestInput;
}

@InputType()
export class BookingLookupInput {
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  id?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @Matches(referencePattern)
  bookingReference?: string;
}

@InputType()
export class CancelBookingInput extends BookingLookupInput {
  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 500)
  reason?: string;
}

export enum BookingPeriod {
  UPCOMING = 'UPCOMING',
  PAST = 'PAST',
}
export enum BookingSort {
  NEWEST = 'NEWEST',
  OLDEST = 'OLDEST',
  CHECK_IN_ASC = 'CHECK_IN_ASC',
  CHECK_IN_DESC = 'CHECK_IN_DESC',
}
registerEnumType(BookingPeriod, { name: 'BookingPeriod' });
registerEnumType(BookingSort, { name: 'BookingSort' });

@InputType()
export class BookingListInput extends OmitType(CatalogListInput, [
  'sort',
  'search',
]) {
  @Field(() => BookingStatus, { nullable: true })
  @whenDefined
  @IsEnum(BookingStatus)
  status?: BookingStatus;
  @Field(() => BookingPeriod, { nullable: true })
  @whenDefined
  @IsEnum(BookingPeriod)
  period?: BookingPeriod;
  @Field(() => BookingSort, { defaultValue: BookingSort.NEWEST })
  @IsEnum(BookingSort)
  sort = BookingSort.NEWEST;
}

@InputType()
export class ManagedBookingListInput extends BookingListInput {
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  hotelId?: string;
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  memberId?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @Matches(referencePattern)
  bookingReference?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @uppercased
  @Matches(/^[A-Z]{3}$/)
  currency?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @Matches(DATE_ONLY)
  checkIn?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @Matches(DATE_ONLY)
  checkOut?: string;
  @Field(() => String, { nullable: true })
  @whenDefined
  @Matches(DATE_ONLY)
  createdDate?: string;
}
