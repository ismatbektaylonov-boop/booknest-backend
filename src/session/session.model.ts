import { Field, ID, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class MemberSession {
  @Field(() => ID) _id!: string;
  @Field() userAgent!: string;
  @Field(() => Date) createdAt!: Date;
  @Field(() => Date) lastUsedAt!: Date;
  @Field(() => Date) expiresAt!: Date;
}
