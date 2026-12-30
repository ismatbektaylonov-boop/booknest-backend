import { Args, Query, Resolver } from '@nestjs/graphql';
import { Public } from '../auth/auth.decorators.js';
import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import {
  AvailableRoomTypesInput,
  CheckRoomAvailabilityInput,
} from './availability.dto.js';
import {
  AvailableRoomTypePage,
  RoomAvailability,
} from './availability.model.js';
import { AvailabilityService } from './availability.service.js';

@Resolver()
export class AvailabilityResolver {
  constructor(private readonly availability: AvailabilityService) {}

  @Public()
  @Query(() => AvailableRoomTypePage)
  getAvailableRoomTypes(
    @Args('input') input: AvailableRoomTypesInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.availability.getAvailableRoomTypes(input, locale);
  }

  @Public()
  @Query(() => RoomAvailability)
  checkRoomAvailability(@Args('input') input: CheckRoomAvailabilityInput) {
    return this.availability.checkRoomAvailability(input);
  }
}
