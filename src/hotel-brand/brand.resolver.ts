import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public, Roles } from '../auth/auth.decorators.js';
import { Hotel, HotelPage } from '../hotel/hotel.model.js';
import { HotelListInput } from '../hotel/hotel.dto.js';
import { HotelService } from '../hotel/hotel.service.js';
import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { MemberRole } from '../member/member.schema.js';
import {
  CreateHotelBrandInput,
  HotelBrandListInput,
  ManagedHotelBrandListInput,
  UpdateHotelBrandInput,
} from './brand.dto.js';
import { BrandStatus } from './brand.enums.js';
import {
  HotelBrand,
  HotelBrandPage,
  ManagedHotelBrand,
  ManagedHotelBrandPage,
} from './brand.model.js';
import { HotelBrandService } from './brand.service.js';

@Resolver()
export class HotelBrandResolver {
  constructor(
    private readonly brands: HotelBrandService,
    private readonly hotels: HotelService,
  ) {}

  @Public()
  @Query(() => HotelBrandPage)
  getHotelBrands(
    @Args('input', { defaultValue: {} }) input: HotelBrandListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.brands.list(input, locale);
  }

  @Public()
  @Query(() => HotelBrand)
  getHotelBrand(@Args('slug') slug: string, @CatalogLocale() locale: Locale) {
    return this.brands.publicBrand(slug, locale);
  }

  @Public()
  @Query(() => HotelPage)
  async getBrandHotels(
    @Args('brandSlug') slug: string,
    @Args('input', { defaultValue: {} }) input: HotelListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.brandList(
      (await this.brands.active(slug))._id,
      input,
      locale,
    );
  }

  @Public()
  @Query(() => Hotel, { nullable: true })
  async getFlagshipHotel(
    @Args('brandSlug') slug: string,
    @CatalogLocale() locale: Locale,
  ) {
    return this.hotels.flagship((await this.brands.active(slug))._id, locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedHotelBrandPage)
  getAllHotelBrandsByAdmin(
    @Args('input', { defaultValue: {} }) input: ManagedHotelBrandListInput,
  ) {
    return this.brands.list(input);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedHotelBrand)
  getHotelBrandByAdmin(@Args('id', { type: () => ID }) id: string) {
    return this.brands.adminBrand(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotelBrand)
  createHotelBrand(@Args('input') input: CreateHotelBrandInput) {
    return this.brands.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotelBrand)
  updateHotelBrand(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateHotelBrandInput,
  ) {
    return this.brands.update(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedHotelBrand)
  changeHotelBrandStatus(
    @Args('id', { type: () => ID }) id: string,
    @Args('status', { type: () => BrandStatus }) status: BrandStatus,
  ) {
    return this.brands.changeStatus(id, status);
  }
}
