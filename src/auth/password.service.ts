import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';

@Injectable()
export class PasswordService {
  private dummy?: Promise<string>;

  hash(password: string) {
    return hash(password, {
      type: argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async verify(password: string, hashToCheck?: string) {
    const candidate =
      hashToCheck ??
      (await (this.dummy ??= this.hash(randomBytes(32).toString('hex'))));
    const matches = await verify(candidate, password);
    return !!hashToCheck && matches;
  }
}
