import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SessionModule } from '../session/session.module.js';
import { MemberResolver } from './member.resolver.js';
import { MemberService } from './member.service.js';

@Module({
  imports: [DatabaseModule, SessionModule],
  providers: [MemberResolver, MemberService],
  exports: [MemberService],
})
export class MemberModule {}
