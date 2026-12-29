import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public, Roles } from '../auth/auth.decorators.js';
import { MemberRole } from '../member/member.schema.js';
import {
  AdminCityListInput,
  CityListInput,
  CreateCityInput,
  UpdateCityInput,
} from './city.dto.js';
import { City, CityPage } from './city.model.js';
import { CityService } from './city.service.js';

@Resolver()
export class CityResolver {
  constructor(private readonly service: CityService) {}

  @Public()
  @Query(() => CityPage)
  getCities(
    @Args('input', { defaultValue: {} }) input: CityListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale);
  }

  @Public()
  @Query(() => City)
  getCity(
    @Args('countrySlug') countrySlug: string,
    @Args('citySlug') citySlug: string,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.bySlug(countrySlug, citySlug, locale);
  }

  @Public()
  @Query(() => CityPage)
  getFeaturedCities(
    @Args('input', { defaultValue: {} }) input: CityListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale, true);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => CityPage)
  getAllCitiesByAdmin(
    @Args('input', { defaultValue: {} }) input: AdminCityListInput,
  ) {
    return this.service.adminList(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => City)
  createCity(@Args('input') input: CreateCityInput) {
    return this.service.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => City)
  updateCity(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateCityInput,
  ) {
    return this.service.update(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => City)
  archiveCity(@Args('id', { type: () => ID }) id: string) {
    return this.service.archive(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => City)
  restoreCity(@Args('id', { type: () => ID }) id: string) {
    return this.service.restore(id);
  }
}
