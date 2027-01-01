import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
} from '@nestjs/graphql';
import { CatalogPage } from '../common/catalog/catalog.model.js';
import { MinorUnitAmount } from '../room-type/minor-unit-amount.scalar.js';
import { BookingStatus, PaymentStatus } from './booking.schema.js';

@ObjectType()
class BookingGuest {
  @Field() firstName!: string;
  @Field() lastName!: string;
  @Field() email!: string;
  @Field() phone!: string;
  @Field(() => String, { nullable: true }) specialRequests?: string | null;
}

@ObjectType()
class BookingPrice {
  @Field() currency!: string;
  @Field(() => Int) currencyMinorUnits!: number;
  @Field(() => MinorUnitAmount) nightlyPrice!: number;
  @Field(() => MinorUnitAmount) totalPrice!: number;
  @Field(() => Int) numberOfNights!: number;
  @Field(() => Int) numberOfRooms!: number;
  @Field(() => GraphQLISODateTime) capturedAt!: Date;
}

@ObjectType()
export class Booking {
  @Field(() => ID) _id!: string;
  @Field() isDemo!: boolean;
  @Field() bookingReference!: string;
  @Field(() => ID) memberId!: string;
  @Field(() => ID) hotelId!: string;
  @Field(() => ID) roomTypeId!: string;
  @Field() hotelName!: string;
  @Field() roomTypeName!: string;
  @Field() hotelTimezone!: string;
  @Field() checkIn!: string;
  @Field() checkOut!: string;
  @Field(() => Int) adults!: number;
  @Field(() => Int) children!: number;
  @Field(() => BookingGuest) guestInformation!: BookingGuest;
  @Field(() => BookingPrice) priceSnapshot!: BookingPrice;
  @Field(() => BookingStatus) bookingStatus!: BookingStatus;
  @Field(() => PaymentStatus) paymentStatus!: PaymentStatus;
  @Field(() => GraphQLISODateTime) holdExpiresAt!: Date;
  @Field(() => GraphQLISODateTime, { nullable: true })
  confirmedAt?: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true })
  cancelledAt?: Date | null;
  @Field(() => String, { nullable: true }) cancellationReason?: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) expiredAt?: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true })
  completedAt?: Date | null;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
  @Field(() => GraphQLISODateTime) updatedAt!: Date;
}

@ObjectType()
export class BookingPage extends CatalogPage {
  @Field(() => [Booking]) items!: Booking[];
}
