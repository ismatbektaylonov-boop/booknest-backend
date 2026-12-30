import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedMember, Roles } from '../auth/auth.decorators.js';
import { GraphqlRateLimitGuard } from '../auth/auth.guards.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { MemberRole } from '../member/member.schema.js';
import {
  BookingListInput,
  BookingLookupInput,
  CancelBookingInput,
  CreateBookingHoldInput,
  ManagedBookingListInput,
} from './booking.dto.js';
import { Booking, BookingPage } from './booking.model.js';
import { BookingReads, bookingView } from './booking.reads.js';
import { BookingAction } from './booking.rules.js';
import { BookingService } from './booking.service.js';

@Resolver()
export class BookingResolver {
  constructor(
    private readonly bookings: BookingService,
    private readonly reads: BookingReads,
  ) {}

  @UseGuards(GraphqlRateLimitGuard)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Mutation(() => Booking)
  async createBookingHold(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CreateBookingHoldInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(await this.bookings.createHold(input, actor), locale);
  }

  @Mutation(() => Booking)
  async confirmBooking(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(
      await this.bookings.transition(
        input,
        actor,
        'customer',
        BookingAction.CONFIRM,
      ),
      locale,
    );
  }

  @Mutation(() => Booking)
  async cancelBooking(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CancelBookingInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(
      await this.bookings.transition(
        input,
        actor,
        'customer',
        BookingAction.CANCEL,
        input.reason,
      ),
      locale,
    );
  }

  @Query(() => BookingPage)
  getMyBookings(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.list(input, actor, 'customer', locale);
  }
  @Query(() => Booking)
  getMyBooking(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.one(input, actor, 'customer', locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => BookingPage)
  getAllBookingsByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: ManagedBookingListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.list(input, actor, 'admin', locale, input);
  }
  @Roles(MemberRole.ADMIN)
  @Query(() => Booking)
  getBookingByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.one(input, actor, 'admin', locale);
  }
  @Roles(MemberRole.ADMIN)
  @Mutation(() => Booking)
  async cancelBookingByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CancelBookingInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(
      await this.bookings.transition(
        input,
        actor,
        'admin',
        BookingAction.CANCEL,
        input.reason,
      ),
      locale,
    );
  }
  @Roles(MemberRole.ADMIN)
  @Mutation(() => Booking)
  async completeBookingByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(
      await this.bookings.transition(
        input,
        actor,
        'admin',
        BookingAction.COMPLETE,
      ),
      locale,
    );
  }

  @Roles(MemberRole.MANAGER)
  @Query(() => BookingPage)
  getMyHotelBookings(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: ManagedBookingListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.list(input, actor, 'manager', locale, input);
  }
  @Roles(MemberRole.MANAGER)
  @Query(() => Booking)
  getMyHotelBooking(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.reads.one(input, actor, 'manager', locale);
  }
  @Roles(MemberRole.MANAGER)
  @Mutation(() => Booking)
  async completeMyHotelBooking(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: BookingLookupInput,
    @CatalogLocale() locale: Locale,
  ) {
    return bookingView(
      await this.bookings.transition(
        input,
        actor,
        'manager',
        BookingAction.COMPLETE,
      ),
      locale,
    );
  }
}
