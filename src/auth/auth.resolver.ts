import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  InputType,
  Mutation,
  ObjectType,
  Resolver,
} from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import { LoginInput, SignupInput } from '../member/member.dto.js';
import { SessionService } from '../session/session.service.js';
import {
  AuthenticatedMember,
  Public,
  type GraphqlAuthContext,
} from './auth.decorators.js';
import { GraphqlRateLimitGuard, GraphqlRefreshGuard } from './auth.guards.js';
import { AuthService, type AuthenticatedSession } from './auth.service.js';

@ObjectType()
class AuthTokens {
  @Field() accessToken!: string;
  @Field() refreshToken!: string;
}

@InputType()
class ChangePasswordInput {
  @Field()
  @IsString()
  @Length(1, 128)
  currentPassword!: string;

  @Field()
  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

@Resolver()
export class AuthResolver {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Public()
  @UseGuards(GraphqlRateLimitGuard)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @Mutation(() => AuthTokens)
  signup(
    @Args('input') input: SignupInput,
    @Context() context: GraphqlAuthContext,
  ) {
    return this.auth.signup(input, context.req.get('user-agent') ?? '');
  }

  @Public()
  @UseGuards(GraphqlRateLimitGuard)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Mutation(() => AuthTokens)
  login(
    @Args('input') input: LoginInput,
    @Context() context: GraphqlAuthContext,
  ) {
    return this.auth.login(input, context.req.get('user-agent') ?? '');
  }

  @Public()
  @UseGuards(GraphqlRateLimitGuard, GraphqlRefreshGuard)
  @Mutation(() => AuthTokens)
  refreshToken(@Context() context: GraphqlAuthContext) {
    return this.auth.refresh(context.refresh!);
  }

  @Mutation(() => Boolean)
  async logout(@AuthenticatedMember() identity: AuthenticatedSession) {
    await this.sessions.revoke(identity.sessionId, identity.member._id);
    return true;
  }

  @Mutation(() => Boolean)
  async logoutAll(@AuthenticatedMember() identity: AuthenticatedSession) {
    await this.auth.logoutAll(identity);
    return true;
  }

  @UseGuards(GraphqlRateLimitGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Mutation(() => Boolean)
  async changePassword(
    @AuthenticatedMember() identity: AuthenticatedSession,
    @Args('input') input: ChangePasswordInput,
  ) {
    await this.auth.changePassword(
      identity,
      input.currentPassword,
      input.newPassword,
    );
    return true;
  }
}
