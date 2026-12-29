import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { MemberModule } from '../member/member.module.js';
import { SessionModule } from '../session/session.module.js';
import {
  GraphqlAccessGuard,
  GraphqlRateLimitGuard,
  GraphqlRefreshGuard,
  RolesGuard,
} from './auth.guards.js';
import { AuthResolver } from './auth.resolver.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    MemberModule,
    SessionModule,
    ThrottlerModule.forRoot([{ limit: 30, ttl: 60_000 }]),
  ],
  exports: [AuthService],
  providers: [
    AuthResolver,
    AuthService,
    PasswordService,
    TokenService,
    GraphqlRateLimitGuard,
    GraphqlRefreshGuard,
    { provide: APP_GUARD, useClass: GraphqlAccessGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
