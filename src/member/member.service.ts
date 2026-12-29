import { DEFAULT_LOCALE } from '../i18n/locale.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  isObjectIdOrHexString,
  type InferSchemaType,
  type Types,
} from 'mongoose';
import { DatabaseService } from '../database/database.service.js';
import { MemberRole, MemberSchema, MemberStatus } from './member.schema.js';
import {
  MemberSort,
  normalizeEmail,
  type AdminUpdateMemberInput,
  type MemberListInput,
  type UpdateMemberInput,
} from './member.dto.js';

type MemberRecord = InferSchemaType<typeof MemberSchema> & {
  _id: Types.ObjectId;
};

function toMember(record: MemberRecord) {
  const {
    _id,
    memberRole,
    memberStatus,
    memberEmail,
    memberNick,
    memberFullName,
    memberPhone,
    memberImage,
    memberCountry,
    memberPreferredLanguage,
    memberBookings,
    memberReviews,
    memberFavorites,
    lastLoginAt,
    createdAt,
    updatedAt,
  } = record;
  return {
    _id: _id.toHexString(),
    memberRole,
    memberStatus,
    memberEmail,
    memberNick,
    memberFullName,
    memberPhone,
    memberImage,
    memberCountry,
    memberPreferredLanguage: memberPreferredLanguage ?? DEFAULT_LOCALE,
    memberBookings,
    memberReviews,
    memberFavorites,
    lastLoginAt,
    createdAt,
    updatedAt,
  };
}

function profileFields(input: UpdateMemberInput) {
  const fields = [
    'memberNick',
    'memberFullName',
    'memberPhone',
    'memberImage',
    'memberCountry',
  ] as const;
  return Object.fromEntries(
    fields.flatMap((key) =>
      input[key] === undefined ? [] : [[key, input[key]]],
    ),
  );
}

function checkId(id: string) {
  if (!isObjectIdOrHexString(id))
    throw new BadRequestException('Invalid member ID');
}

@Injectable()
export class MemberService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Member', MemberSchema);
  }

  async create(
    email: string,
    nick: string,
    passwordHash: string,
    role = MemberRole.USER,
  ) {
    const model = await this.model();
    try {
      return toMember(
        await model.create({
          memberEmail: normalizeEmail(email),
          memberNick: nick,
          memberPassword: passwordHash,
          memberRole: role,
        }),
      );
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async findByEmail(email: string) {
    const model = await this.model();
    return model
      .findOne({ memberEmail: normalizeEmail(email) })
      .select('+memberPassword +credentialVersion')
      .lean()
      .exec();
  }

  async active(id: string) {
    const model = await this.model();
    const member = await model
      .findOne({ _id: id, memberStatus: MemberStatus.ACTIVE })
      .select('+credentialVersion')
      .lean();
    if (!member) throw new UnauthorizedException();
    return { member: toMember(member), version: member.credentialVersion };
  }

  async recordLogin(id: string, version: number) {
    const model = await this.model();
    const member = await model
      .findOneAndUpdate(
        {
          _id: id,
          credentialVersion: version,
          memberStatus: MemberStatus.ACTIVE,
        },
        { $set: { lastLoginAt: new Date() } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!member) throw new UnauthorizedException('Invalid credentials');
    return toMember(member);
  }

  async changePassword(
    id: string,
    version: number,
    previousHash: string,
    newHash: string,
  ) {
    const model = await this.model();
    const result = await model.updateOne(
      {
        _id: id,
        credentialVersion: version,
        memberStatus: MemberStatus.ACTIVE,
        memberPassword: previousHash,
      },
      { $set: { memberPassword: newHash }, $inc: { credentialVersion: 1 } },
    );
    if (result.modifiedCount !== 1)
      throw new UnauthorizedException('Invalid credentials');
  }

  async advanceCredentialVersion(id: string, version: number) {
    const model = await this.model();
    const result = await model.updateOne(
      {
        _id: id,
        credentialVersion: version,
        memberStatus: MemberStatus.ACTIVE,
      },
      { $inc: { credentialVersion: 1 } },
    );
    if (result.modifiedCount !== 1)
      throw new UnauthorizedException('Invalid session');
  }

  async update(id: string, input: UpdateMemberInput) {
    const model = await this.model();
    const member = await model
      .findOneAndUpdate(
        { _id: id, memberStatus: MemberStatus.ACTIVE },
        {
          $set: {
            ...profileFields(input),
            ...(input.memberPreferredLanguage !== undefined && {
              memberPreferredLanguage: input.memberPreferredLanguage,
            }),
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean();
    if (!member) throw new UnauthorizedException();
    return toMember(member);
  }

  async byId(id: string) {
    checkId(id);
    const model = await this.model();
    const member = await model.findById(id).lean();
    if (!member) throw new NotFoundException('Member not found');
    return toMember(member);
  }

  async list(input: MemberListInput) {
    const model = await this.model();
    const search = input.search?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = search ? new RegExp(search, 'i') : undefined;
    const filter = {
      ...(input.role && { memberRole: input.role }),
      ...(input.status && { memberStatus: input.status }),
      ...(pattern && {
        $or: [
          { memberEmail: pattern },
          { memberNick: pattern },
          { memberFullName: pattern },
        ],
      }),
    };
    const sorts = {
      [MemberSort.NEWEST]: { createdAt: -1, _id: -1 },
      [MemberSort.OLDEST]: { createdAt: 1, _id: 1 },
      [MemberSort.EMAIL]: { memberEmail: 1, _id: 1 },
    } as const;
    const { page, pageSize } = input;
    const [items, total] = await Promise.all([
      model
        .find(filter)
        .sort(sorts[input.sort])
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      model.countDocuments(filter),
    ]);
    return { items: items.map(toMember), total, page, pageSize };
  }

  async updateByAdmin(
    actorId: string,
    id: string,
    input: AdminUpdateMemberInput,
  ) {
    checkId(id);
    const { memberRole, memberStatus } = input;
    if (
      actorId === id.toLowerCase() &&
      (memberRole !== undefined || memberStatus !== undefined)
    ) {
      throw new ForbiddenException(
        'Administrators cannot change their own role or status',
      );
    }
    const model = await this.model();
    const member = await model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...profileFields(input),
            ...(memberRole && { memberRole }),
            ...(memberStatus && { memberStatus }),
          },
          ...(memberStatus && { $inc: { credentialVersion: 1 } }),
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean();
    if (!member) throw new NotFoundException('Member not found');
    return toMember(member);
  }
}
