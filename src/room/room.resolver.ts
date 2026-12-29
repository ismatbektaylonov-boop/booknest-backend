import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthenticatedMember, Roles } from '../auth/auth.decorators.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { MemberRole } from '../member/member.schema.js';
import {
  CreateRoomInput,
  ManagedRoomListInput,
  UpdateRoomInput,
} from './room.dto.js';
import { RoomStatus } from './room.enums.js';
import { Room, RoomPage } from './room.model.js';
import { RoomService } from './room.service.js';

@Resolver()
export class RoomResolver {
  constructor(private readonly rooms: RoomService) {}

  @Roles(MemberRole.ADMIN)
  @Query(() => RoomPage)
  getAllRoomsByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input', { defaultValue: {} }) input: ManagedRoomListInput,
  ) {
    return this.rooms.managedList(actor, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Room)
  createRoom(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CreateRoomInput,
  ) {
    return this.rooms.create(actor, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Room)
  updateRoomByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateRoomInput,
  ) {
    return this.rooms.update(actor, id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Room)
  updateRoomStatusByAdmin(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('status', { type: () => RoomStatus }) status: RoomStatus,
  ) {
    return this.rooms.changeStatus(actor, id, status);
  }

  @Roles(MemberRole.MANAGER)
  @Query(() => RoomPage)
  getMyRooms(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input', { defaultValue: {} }) input: ManagedRoomListInput,
  ) {
    return this.rooms.managedList(actor, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => Room)
  createMyRoom(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('input') input: CreateRoomInput,
  ) {
    return this.rooms.create(actor, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => Room)
  updateMyRoom(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateRoomInput,
  ) {
    return this.rooms.update(actor, id, input);
  }

  @Roles(MemberRole.MANAGER)
  @Mutation(() => Room)
  updateMyRoomStatus(
    @AuthenticatedMember() actor: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('status', { type: () => RoomStatus }) status: RoomStatus,
  ) {
    return this.rooms.changeStatus(actor, id, status);
  }
}
