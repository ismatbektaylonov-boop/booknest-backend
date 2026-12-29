import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public, Roles } from '../auth/auth.decorators.js';
import { MemberRole } from '../member/member.schema.js';
import {
  AdminCountryListInput,
  CountryListInput,
  CreateCountryInput,
  UpdateCountryInput,
} from './country.dto.js';
import { Country, CountryPage } from './country.model.js';
import { CountryService } from './country.service.js';

@Resolver()
export class CountryResolver {
  constructor(private readonly service: CountryService) {}

  @Public()
  @Query(() => CountryPage)
  getCountries(
    @Args('input', { defaultValue: {} }) input: CountryListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale);
  }

  @Public()
  @Query(() => Country)
  getCountry(@Args('slug') slug: string, @CatalogLocale() locale: Locale) {
    return this.service.bySlug(slug, locale);
  }

  @Public()
  @Query(() => CountryPage)
  getFeaturedCountries(
    @Args('input', { defaultValue: {} }) input: CountryListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale, true);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => CountryPage)
  getAllCountriesByAdmin(
    @Args('input', { defaultValue: {} }) input: AdminCountryListInput,
  ) {
    return this.service.adminList(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Country)
  createCountry(@Args('input') input: CreateCountryInput) {
    return this.service.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Country)
  updateCountry(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateCountryInput,
  ) {
    return this.service.update(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Country)
  archiveCountry(@Args('id', { type: () => ID }) id: string) {
    return this.service.archive(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Country)
  restoreCountry(@Args('id', { type: () => ID }) id: string) {
    return this.service.restore(id);
  }
}
