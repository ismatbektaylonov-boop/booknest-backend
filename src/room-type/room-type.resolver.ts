import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthenticatedMember, Public, Roles } from '../auth/auth.decorators.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { MemberRole } from '../member/member.schema.js';
import {
  CreateRoomTypeInput,
  ManagedRoomTypeListInput,
  RoomTypeListInput,
  UpdateRoomTypeInput,
} from './room-type.dto.js';
import { RoomTypeStatus } from './room-type.enums.js';
import {
  ManagedRoomType,
  ManagedRoomTypePage,
  RoomType,
  RoomTypePage,
} from './room-type.model.js';
import { RoomTypeService } from './room-type.service.js';

@Resolver()
export class RoomTypeResolver {
  constructor(private readonly roomTypes: RoomTypeService) {}

  @Public()
  @Query(() => RoomTypePage)
  getRoomTypesByHotel(
    @Args('hotelSlug') hotelSlug: string,
    @Args('input', { defaultValue: {} }) input: RoomTypeListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.roomTypes.publicList(hotelSlug, input, locale);
  }

  @Public()
  @Query(() => RoomType)
  getRoomType(
    @Args('hotelSlug') hotelSlug: string,
    @Args('roomTypeSlug') roomTypeSlug: string,
    @CatalogLocale() locale: Locale,
  ) {
    return this.roomTypes.publicBySlug(hotelSlug, roomTypeSlug, locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedRoomTypePage)
  getAllRoomTypesByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input', { defaultValue: {} }) input: ManagedRoomTypeListInput,
  ) {
    return this.roomTypes.managedList(actor, input);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => ManagedRoomType)
  getRoomTypeByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.roomTypes.adminById(actor, id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  createRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CreateRoomTypeInput,
  ) {
    return this.roomTypes.create(actor, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  updateRoomTypeByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateRoomTypeInput,
  ) {
    return this.roomTypes.update(actor, id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  publishRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.roomTypes.changeStatus(actor, id, RoomTypeStatus.ACTIVE);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  deactivateRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.roomTypes.changeStatus(actor, id, RoomTypeStatus.INACTIVE);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  archiveRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.roomTypes.changeStatus(actor, id, RoomTypeStatus.ARCHIVED);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => ManagedRoomType)
  restoreRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.roomTypes.changeStatus(actor, id, RoomTypeStatus.DRAFT);
  }

  @Roles(MemberRole.MANAGER)
  @Query(() => ManagedRoomTypePage)
  getMyRoomTypes(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input', { defaultValue: {} }) input: ManagedRoomTypeListInput,
  ) {
    return this.roomTypes.managedList(actor, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => ManagedRoomType)
  createMyRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CreateRoomTypeInput,
  ) {
    return this.roomTypes.create(actor, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => ManagedRoomType)
  updateMyRoomType(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateRoomTypeInput,
  ) {
    return this.roomTypes.update(actor, id, input);
  }
}
