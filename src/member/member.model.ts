import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Locale } from '../i18n/locale.js';
import { MemberRole, MemberStatus } from './member.schema.js';

@ObjectType()
export class Member {
  @Field(() => ID) _id!: string;
  @Field(() => MemberRole) memberRole!: MemberRole;
  @Field(() => MemberStatus) memberStatus!: MemberStatus;
  @Field() memberEmail!: string;
  @Field() memberNick!: string;
  @Field(() => String, { nullable: true }) memberFullName?: string | null;
  @Field(() => String, { nullable: true }) memberPhone?: string | null;
  @Field(() => String, { nullable: true }) memberImage?: string | null;
  @Field(() => String, { nullable: true }) memberCountry?: string | null;
  @Field(() => Locale) memberPreferredLanguage!: Locale;
  @Field(() => Int) memberBookings!: number;
  @Field(() => Int) memberReviews!: number;
  @Field(() => Int) memberFavorites!: number;
  @Field(() => Date, { nullable: true }) lastLoginAt?: Date | null;
  @Field(() => Date) createdAt!: Date;
  @Field(() => Date) updatedAt!: Date;
}

@ObjectType()
export class MemberPage {
  @Field(() => [Member]) items!: Member[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) pageSize!: number;
}
