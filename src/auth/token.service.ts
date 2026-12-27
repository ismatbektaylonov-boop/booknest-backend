import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, jwtVerify } from 'jose';
import { randomUUID } from 'node:crypto';
import type { Environment } from '../config/environment.js';

type TokenKind = 'access' | 'refresh';
const ISSUER = 'booknest';
const AUDIENCE = 'booknest-api';
const objectIdPattern = /^[a-f\d]{24}$/;

@Injectable()
export class TokenService {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  private key(kind: TokenKind) {
    const secret = this.config.get(
      kind === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET',
      { infer: true },
    );
    if (!secret) throw new ServiceUnavailableException();
    return Buffer.from(secret);
  }

  async issue(
    kind: TokenKind,
    memberId: string,
    sessionId: string,
    expiresAt?: Date,
  ) {
    const expiry =
      kind === 'access'
        ? this.config.get('JWT_ACCESS_EXPIRES_IN', { infer: true })
        : expiresAt
          ? Math.floor(expiresAt.getTime() / 1000)
          : this.config.get('JWT_REFRESH_EXPIRES_IN', { infer: true });
    return new SignJWT({ sid: sessionId, tokenType: kind })
      .setProtectedHeader({ alg: 'HS256', typ: `booknest-${kind}+jwt` })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(memberId)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(expiry)
      .sign(this.key(kind));
  }

  async verify(kind: TokenKind, token: string) {
    const key = this.key(kind);
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ['HS256'],
        typ: `booknest-${kind}+jwt`,
        issuer: ISSUER,
        audience: AUDIENCE,
        requiredClaims: ['sub', 'sid', 'jti', 'iat', 'exp', 'tokenType'],
        maxTokenAge: kind === 'access' ? '15m' : '7d',
      });
      const { sub, sid, tokenType } = payload;
      if (
        tokenType !== kind ||
        typeof sub !== 'string' ||
        typeof sid !== 'string' ||
        !objectIdPattern.test(sub) ||
        !objectIdPattern.test(sid)
      )
        throw new UnauthorizedException();
      return { memberId: sub, sessionId: sid };
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
