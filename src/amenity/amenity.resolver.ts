import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public, Roles } from '../auth/auth.decorators.js';
import { MemberRole } from '../member/member.schema.js';
import {
  AdminAmenityListInput,
  AmenityListInput,
  CreateAmenityInput,
  UpdateAmenityInput,
} from './amenity.dto.js';
import { Amenity, AmenityPage } from './amenity.model.js';
import { AmenityService } from './amenity.service.js';

@Resolver()
export class AmenityResolver {
  constructor(private readonly service: AmenityService) {}

  @Public()
  @Query(() => AmenityPage)
  getAmenities(
    @Args('input', { defaultValue: {} }) input: AmenityListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => AmenityPage)
  getAllAmenitiesByAdmin(
    @Args('input', { defaultValue: {} }) input: AdminAmenityListInput,
  ) {
    return this.service.adminList(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Amenity)
  createAmenity(@Args('input') input: CreateAmenityInput) {
    return this.service.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Amenity)
  updateAmenity(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateAmenityInput,
  ) {
    return this.service.update(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Amenity)
  archiveAmenity(@Args('id', { type: () => ID }) id: string) {
    return this.service.archive(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Amenity)
  restoreAmenity(@Args('id', { type: () => ID }) id: string) {
    return this.service.restore(id);
  }
}
