import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { MemberRole } from '../member/member.schema.js';
import { authContext, PUBLIC_KEY, ROLE_KEY } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';

function bearer(context: ExecutionContext) {
  const token = /^Bearer ([^\s]+)$/i.exec(
    authContext(context).req.headers.authorization ?? '',
  )?.[1];
  if (!token || token.length > 4096)
    throw new UnauthorizedException('Bearer token required');
  return token;
}

@Injectable()
export class GraphqlAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType<string>() !== 'graphql') return true;

    const graphql = authContext(context);
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    graphql.identity = await this.auth.authenticate(bearer(context));
    return true;
  }
}

@Injectable()
export class GraphqlRefreshGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext) {
    const token = bearer(context);
    authContext(context).refresh = {
      token,
      ...(await this.tokens.verify('refresh', token)),
    };
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<MemberRole[]>(ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const member = authContext(context).identity?.member;
    if (!member || !roles.includes(member.memberRole))
      throw new ForbiddenException();
    return true;
  }
}

@Injectable()
export class GraphqlRateLimitGuard extends ThrottlerGuard {
  protected override getRequestResponse(context: ExecutionContext) {
    const { req, res } = authContext(context);
    return { req, res };
  }
}
