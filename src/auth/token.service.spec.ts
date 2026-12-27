import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import {
  validateEnvironment,
  type Environment,
} from '../config/environment.js';
import { TokenService } from './token.service.js';

describe('token service', () => {
  const makeService = () =>
    new TokenService(
      new ConfigService<Environment, true>(
        validateEnvironment({
          JWT_ACCESS_SECRET: randomBytes(32).toString('base64'),
          JWT_REFRESH_SECRET: randomBytes(32).toString('base64'),
        }),
      ),
    );
  const memberId = new Types.ObjectId().toHexString();
  const sessionId = new Types.ObjectId().toHexString();

  it('validates the token type, signature and session identifier', async () => {
    const service = makeService();
    const access = await service.issue('access', memberId, sessionId);
    await expect(service.verify('access', access)).resolves.toEqual({
      memberId,
      sessionId,
    });
    await expect(service.verify('refresh', access)).rejects.toThrow(
      'Invalid token',
    );
    await expect(makeService().verify('access', access)).rejects.toThrow(
      'Invalid token',
    );
    const invalidSession = await service.issue('access', memberId, 'invalid');
    await expect(service.verify('access', invalidSession)).rejects.toThrow(
      'Invalid token',
    );
  });

  it('rejects expired refresh tokens', async () => {
    const service = makeService();
    const token = await service.issue(
      'refresh',
      memberId,
      sessionId,
      new Date(Date.now() - 1000),
    );
    await expect(service.verify('refresh', token)).rejects.toThrow(
      'Invalid token',
    );
  });
});
