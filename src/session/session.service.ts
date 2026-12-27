import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Schema, Types, isObjectIdOrHexString } from 'mongoose';
import { DatabaseService } from '../database/database.service.js';

export const SessionSchema = new Schema({
  memberId: { type: Schema.Types.ObjectId, required: true, index: true },
  refreshTokenHash: { type: String, required: true, select: false },
  credentialVersion: { type: Number, required: true, select: false },
  userAgent: { type: String, required: true },
  createdAt: { type: Date, required: true },
  lastUsedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: { type: Date, default: null },
});

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Session', SessionSchema);
  }

  async create(
    id: string,
    memberId: string,
    version: number,
    refreshToken: string,
    expiresAt: Date,
    userAgent: string,
  ) {
    const model = await this.model();
    const now = new Date();
    await model.create({
      _id: new Types.ObjectId(id),
      memberId,
      credentialVersion: version,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: userAgent.slice(0, 512) || 'Unknown',
      createdAt: now,
      lastUsedAt: now,
      expiresAt,
    });
  }

  async requireActive(id: string, memberId: string, version: number) {
    const model = await this.model();
    const session = await model
      .findOne({
        _id: id,
        memberId,
        credentialVersion: version,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .lean();
    if (!session) throw new UnauthorizedException('Invalid session');
    return session;
  }

  async rotate(
    id: string,
    memberId: string,
    version: number,
    previousToken: string,
    newToken: string,
  ) {
    const model = await this.model();
    const now = new Date();
    const active = {
      _id: id,
      memberId,
      credentialVersion: version,
      revokedAt: null,
      expiresAt: { $gt: now },
    };
    const result = await model.updateOne(
      { ...active, refreshTokenHash: hashToken(previousToken) },
      { $set: { refreshTokenHash: hashToken(newToken), lastUsedAt: now } },
    );
    if (result.modifiedCount === 1) return;

    // The caller has already verified a signed refresh token for this session.
    // If the session is still active, a different token has already spent it.
    await model.updateOne(active, { $set: { revokedAt: now } });
    throw new UnauthorizedException('Invalid session');
  }

  async list(memberId: string, version: number) {
    const model = await this.model();
    const sessions = await model
      .find({
        memberId,
        credentialVersion: version,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastUsedAt: -1, _id: -1 })
      .lean();
    return sessions.map(
      ({ _id, userAgent, createdAt, lastUsedAt, expiresAt }) => ({
        _id: _id.toHexString(),
        userAgent,
        createdAt,
        lastUsedAt,
        expiresAt,
      }),
    );
  }

  async revoke(id: string, memberId: string) {
    if (!isObjectIdOrHexString(id))
      throw new NotFoundException('Session not found');
    const model = await this.model();
    const result = await model.updateOne(
      { _id: id, memberId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    if (result.modifiedCount !== 1)
      throw new NotFoundException('Session not found');
  }

  async revokeAll(memberId: string, version: number) {
    const model = await this.model();
    await model.updateMany(
      {
        memberId,
        revokedAt: null,
        credentialVersion: { $lte: version },
      },
      { $set: { revokedAt: new Date() } },
    );
  }
}
