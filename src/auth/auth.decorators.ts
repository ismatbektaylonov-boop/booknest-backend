import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Request, Response } from 'express';
import type { AuthenticatedSession } from './auth.service.js';
import type { MemberRole } from '../member/member.schema.js';

export interface GraphqlAuthContext {
  req: Request;
  res: Response;
  identity?: AuthenticatedSession;
  refresh?: { token: string; memberId: string; sessionId: string };
}

export function authContext(context: ExecutionContext) {
  return GqlExecutionContext.create(context).getContext<GraphqlAuthContext>();
}

export const PUBLIC_KEY = 'booknest.public';
export const ROLE_KEY = 'booknest.roles';

export const Public = () => SetMetadata(PUBLIC_KEY, true);
export const Roles = (...roles: MemberRole[]) => SetMetadata(ROLE_KEY, roles);

export const AuthenticatedMember = createParamDecorator(
  (_, context: ExecutionContext) => authContext(context).identity,
);
