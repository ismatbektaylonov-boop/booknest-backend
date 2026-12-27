import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthenticatedMember, Roles } from '../auth/auth.decorators.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { MemberSession } from '../session/session.model.js';
import { SessionService } from '../session/session.service.js';
import {
  AdminUpdateMemberInput,
  MemberListInput,
  UpdateMemberInput,
} from './member.dto.js';
import { Member, MemberPage } from './member.model.js';
import { MemberRole } from './member.schema.js';
import { MemberService } from './member.service.js';

@Resolver()
export class MemberResolver {
  constructor(
    private readonly members: MemberService,
    private readonly sessions: SessionService,
  ) {}

  @Query(() => Member)
  getMe(@AuthenticatedMember() identity: AuthenticatedSession) {
    return identity.member;
  }

  @Query(() => [MemberSession])
  getMySessions(@AuthenticatedMember() identity: AuthenticatedSession) {
    return this.sessions.list(identity.member._id, identity.version);
  }

  @Mutation(() => Member)
  updateMember(
    @AuthenticatedMember() identity: AuthenticatedSession,
    @Args('input') input: UpdateMemberInput,
  ) {
    return this.members.update(identity.member._id, input);
  }

  @Mutation(() => Boolean)
  async revokeSession(
    @AuthenticatedMember() identity: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    await this.sessions.revoke(id, identity.member._id);
    return true;
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => MemberPage)
  getAllMembers(@Args('input', { defaultValue: {} }) input: MemberListInput) {
    return this.members.list(input);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => Member)
  getMemberById(@Args('id', { type: () => ID }) id: string) {
    return this.members.byId(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Member)
  updateMemberByAdmin(
    @AuthenticatedMember() identity: AuthenticatedSession,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: AdminUpdateMemberInput,
  ) {
    return this.members.updateByAdmin(identity.member._id, id, input);
  }
}
