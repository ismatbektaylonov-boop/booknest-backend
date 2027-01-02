import { SetHotelBrandBranchInput } from '../hotel-brand/brand.dto.js';
import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthenticatedMember, Public, Roles } from '../auth/auth.decorators.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { objectId } from '../common/catalog/catalog.js';
import { MemberRole } from '../member/member.schema.js';
import {
  CreateHotelInput,
  HotelListInput,
  ManagedHotelListInput,
  UpdateHotelByAdminInput,
  UpdateMyHotelInput,
} from './hotel.dto.js';
import { HotelStatus } from './hotel.enums.js';
import {
  Hotel,
  HotelPage,
  ManagedHotel,
  ManagedHotelPage,
} from './hotel.model.js';
import { HotelService } from './hotel.service.js';

@Resolver()
export class HotelResolver {
  constructor(private readonly hotels: HotelService) {}

  @Public()
  @Query(() => HotelPage)
  getHotels(
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.publicList(input, locale);
  }

  @Public()
  @Query(() => Hotel)
  getHotel(@Args('slug') slug: string, @CatalogLocale() locale: Locale) {
    return this.hotels.publicBySlug(slug, locale);
  }

  @Public()
  @Query(() => HotelPage)
  getFeaturedHotels(
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.publicList(input, locale, true);
  }

  @Public()
  @Query(() => HotelPage)
  getHotelsByCountry(
    @Args('countryId', { type: () => ID }) id: string,
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.publicList(input, locale, input.featured, {
      countryId: objectId(id),
    });
  }

  @Public()
  @Query(() => HotelPage)
  getHotelsByCity(
    @Args('cityId', { type: () => ID }) id: string,
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.publicList(input, locale, input.featured, {
      cityId: objectId(id),
    });
  }

  @Public()
  @Query(() => HotelPage)
  getHotelsByCategory(
    @Args('categoryId', { type: () => ID }) id: string,
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.publicList(input, locale, input.featured, {
      categoryId: objectId(id),
    });
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedHotelPage)
  getAllHotelsByAdmin(
    @Args('input', { defaultValue: {} }) input: ManagedHotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.adminList(input, locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedHotel)
  getHotelByAdmin(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.adminById(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  createHotel(@Args('input') input: CreateHotelInput) {
    return this.hotels.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  updateHotelByAdmin(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateHotelByAdminInput,
  ) {
    return this.hotels.updateByAdmin(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  setHotelBrandBranch(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: SetHotelBrandBranchInput,
  ) {
    return this.hotels.setBrandBranch(actor, id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  publishHotel(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.changeStatus(id, HotelStatus.ACTIVE);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  deactivateHotel(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.changeStatus(id, HotelStatus.INACTIVE);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  archiveHotel(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.changeStatus(id, HotelStatus.ARCHIVED);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  restoreHotel(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.changeStatus(id, HotelStatus.DRAFT);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  assignHotelManager(
    @Args('id', { type: () => ID }) id: string,
    @Args('managerId', { type: () => ID }) managerId: string,
  ) {
    return this.hotels.assignManager(id, managerId);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotel)
  removeHotelManager(@Args('id', { type: () => ID }) id: string) {
    return this.hotels.assignManager(id, null);
  }

  @Roles(MemberRole.MANAGER)
  @Query(() => ManagedHotelPage)
  getMyHotels(
    @AuthenticatedMember() owner: AuthenticatedSession,
    @Args('input', { defaultValue: {} }) input: ManagedHotelListInput,
  ) {
    return this.hotels.managerList(owner, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => ManagedHotel)
  updateMyHotel(
    @AuthenticatedMember() owner: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateMyHotelInput,
  ) {
    return this.hotels.updateByManager(owner, id, input);
  }
}
