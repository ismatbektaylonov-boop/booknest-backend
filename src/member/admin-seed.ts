import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { PasswordService } from '../auth/password.service.js';
import { SignupInput } from './member.dto.js';
import { MemberRole } from './member.schema.js';
import type { MemberService } from './member.service.js';

export async function seedAdmin(
  members: MemberService,
  passwords: PasswordService,
  email: string,
  password: string,
  nick: string,
) {
  const input = plainToInstance(SignupInput, {
    memberEmail: email,
    memberPassword: password,
    memberNick: nick,
  });
  if ((await validate(input)).length > 0) {
    throw new Error(
      'Set valid ADMIN_EMAIL, ADMIN_PASSWORD (12–128 characters), and ADMIN_NICK',
    );
  }

  const checkExisting = async () => {
    const member = await members.findByEmail(input.memberEmail);
    if (!member) return false;
    if (member.memberRole !== MemberRole.ADMIN)
      throw new Error('Seed email belongs to a non-administrator');
    return true;
  };

  if (await checkExisting()) return false;
  try {
    await members.create(
      input.memberEmail,
      input.memberNick,
      await passwords.hash(input.memberPassword),
      MemberRole.ADMIN,
    );
    return true;
  } catch (error) {
    if (error instanceof ConflictException && (await checkExisting()))
      return false;
    throw error;
  }
}
