import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { MemberService } from '../member/member.service.js';
import { MemberStatus } from '../member/member.schema.js';
import type { LoginInput, SignupInput } from '../member/member.dto.js';
import { SessionService } from '../session/session.service.js';
import { TokenService } from './token.service.js';
import { PasswordService } from './password.service.js';

type MemberIdentity = Awaited<ReturnType<MemberService['active']>>;
export type AuthenticatedSession = MemberIdentity & { sessionId: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly members: MemberService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly passwords: PasswordService,
  ) {}

  async signup(input: SignupInput, userAgent: string) {
    const member = await this.members.create(
      input.memberEmail,
      input.memberNick,
      await this.passwords.hash(input.memberPassword),
    );
    return this.openSession(member._id, 0, userAgent);
  }

  async login(input: LoginInput, userAgent: string) {
    const member = await this.members.findByEmail(input.memberEmail);
    const valid = await this.passwords.verify(
      input.memberPassword,
      member?.memberPassword,
    );
    if (!valid || member?.memberStatus !== MemberStatus.ACTIVE)
      throw new UnauthorizedException('Invalid credentials');
    const id = member._id.toHexString();
    await this.members.recordLogin(id, member.credentialVersion);
    return this.openSession(id, member.credentialVersion, userAgent);
  }

  private async openSession(
    memberId: string,
    version: number,
    userAgent: string,
  ) {
    const sessionId = new Types.ObjectId().toHexString();
    const expiresAt = new Date(
      (Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60) * 1000,
    );
    const pair = await this.issuePair(memberId, sessionId, expiresAt);
    await this.sessions.create(
      sessionId,
      memberId,
      version,
      pair.refreshToken,
      expiresAt,
      userAgent,
    );
    return pair;
  }

  private async issuePair(
    memberId: string,
    sessionId: string,
    expiresAt: Date,
  ) {
    const [accessToken, refreshToken] = await Promise.all([
      this.tokens.issue('access', memberId, sessionId),
      this.tokens.issue('refresh', memberId, sessionId, expiresAt),
    ]);
    return { accessToken, refreshToken };
  }

  async authenticate(token: string): Promise<AuthenticatedSession> {
    const { memberId, sessionId } = await this.tokens.verify('access', token);
    const identity = await this.members.active(memberId);
    await this.sessions.requireActive(sessionId, memberId, identity.version);
    return { ...identity, sessionId };
  }

  async refresh({
    token,
    memberId,
    sessionId,
  }: {
    token: string;
    memberId: string;
    sessionId: string;
  }) {
    const identity = await this.members.active(memberId);
    const session = await this.sessions.requireActive(
      sessionId,
      memberId,
      identity.version,
    );
    const pair = await this.issuePair(memberId, sessionId, session.expiresAt);
    await this.sessions.rotate(
      sessionId,
      memberId,
      identity.version,
      token,
      pair.refreshToken,
    );
    return pair;
  }

  async logoutAll(identity: AuthenticatedSession) {
    const memberId = identity.member._id;
    await this.members.advanceCredentialVersion(memberId, identity.version);
    await this.sessions.revokeAll(memberId, identity.version);
  }

  async changePassword(
    identity: AuthenticatedSession,
    previous: string,
    next: string,
  ) {
    const member = await this.members.findByEmail(identity.member.memberEmail);
    if (
      !member ||
      member.credentialVersion !== identity.version ||
      !(await this.passwords.verify(previous, member.memberPassword))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const hash = await this.passwords.hash(next);
    await this.members.changePassword(
      identity.member._id,
      identity.version,
      member.memberPassword,
      hash,
    );
    // Advancing the member version invalidates old tokens even if this cleanup fails.
    await this.sessions.revokeAll(identity.member._id, identity.version);
  }
}
