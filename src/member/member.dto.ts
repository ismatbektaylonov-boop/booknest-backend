import { Field, InputType, Int, OmitType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { registerEnumType } from '@nestjs/graphql';
import { Locale } from '../i18n/locale.js';
import { MemberRole, MemberStatus } from './member.schema.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);
const present = ValidateIf((_, value: unknown) => value !== undefined);

@InputType()
export class LoginInput {
  @Field()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail()
  @MaxLength(254)
  memberEmail!: string;

  @Field()
  @IsString()
  @Length(1, 128)
  memberPassword!: string;
}

@InputType()
export class SignupInput extends LoginInput {
  @Field()
  @IsString()
  @Length(12, 128)
  declare memberPassword: string;

  @Field()
  @trim
  @IsString()
  @Length(2, 40)
  memberNick!: string;
}

@InputType()
export class UpdateMemberInput {
  @Field(() => String, { nullable: true })
  @present
  @trim
  @IsString()
  @Length(2, 40)
  memberNick?: string;

  @Field(() => String, { nullable: true })
  @present
  @trim
  @IsString()
  @Length(1, 100)
  memberFullName?: string;

  @Field(() => String, { nullable: true })
  @present
  @Matches(/^\+[1-9]\d{6,14}$/)
  memberPhone?: string;

  @Field(() => String, { nullable: true })
  @present
  @MaxLength(2048)
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  memberImage?: string;

  @Field(() => String, { nullable: true })
  @present
  @Matches(/^[A-Z]{2}$/)
  memberCountry?: string;

  @Field(() => Locale, { nullable: true })
  @present
  @IsEnum(Locale)
  memberPreferredLanguage?: Locale;
}

@InputType()
export class AdminUpdateMemberInput extends OmitType(UpdateMemberInput, [
  'memberPreferredLanguage',
] as const) {
  @Field(() => MemberRole, { nullable: true })
  @present
  @IsEnum(MemberRole)
  memberRole?: MemberRole;

  @Field(() => MemberStatus, { nullable: true })
  @present
  @IsEnum(MemberStatus)
  memberStatus?: MemberStatus;
}

export enum MemberSort {
  NEWEST = 'NEWEST',
  OLDEST = 'OLDEST',
  EMAIL = 'EMAIL',
}

registerEnumType(MemberSort, { name: 'MemberSort' });

@InputType()
export class MemberListInput {
  @Field(() => Int, { defaultValue: 1 })
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @Field(() => Int, { defaultValue: 20 })
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;

  @Field(() => MemberRole, { nullable: true })
  @present
  @IsEnum(MemberRole)
  role?: MemberRole;

  @Field(() => MemberStatus, { nullable: true })
  @present
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @Field(() => String, { nullable: true })
  @present
  @trim
  @IsString()
  @Length(1, 80)
  search?: string;

  @Field(() => MemberSort, { defaultValue: MemberSort.NEWEST })
  @IsEnum(MemberSort)
  sort = MemberSort.NEWEST;
}
