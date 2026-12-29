import { Field, ID, InputType, OmitType, PartialType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import {
  CatalogListInput,
  trimmed,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import { normalizeRoomNumber, ROOM_NUMBER } from './room-number.js';
import { RoomStatus } from './room.enums.js';

@InputType()
export class CreateRoomInput {
  @Field(() => ID)
  @IsMongoId()
  hotelId!: string;

  @Field(() => ID)
  @IsMongoId()
  roomTypeId!: string;

  @Field()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeRoomNumber(value) : value,
  )
  @Matches(ROOM_NUMBER)
  roomNumber!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 16)
  roomFloor?: string | null;
}

@InputType()
export class UpdateRoomInput extends PartialType(
  OmitType(CreateRoomInput, ['hotelId'] as const),
  { skipNullProperties: false },
) {}

@InputType()
export class ManagedRoomListInput extends CatalogListInput {
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  hotelId?: string;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  roomTypeId?: string;

  @Field(() => RoomStatus, { nullable: true })
  @whenDefined
  @IsEnum(RoomStatus)
  status?: RoomStatus;
}
