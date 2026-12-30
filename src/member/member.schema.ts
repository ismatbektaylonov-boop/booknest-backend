import { registerEnumType } from '@nestjs/graphql';
import { Schema } from 'mongoose';
import { DEFAULT_LOCALE, Locale } from '../i18n/locale.js';

export enum MemberRole {
  USER = 'USER',
  MANAGER = 'MANAGER',
  ADMIN = 'ADMIN',
}

export enum MemberStatus {
  ACTIVE = 'ACTIVE',
  BLOCKED = 'BLOCKED',
  DELETED = 'DELETED',
}

registerEnumType(MemberRole, { name: 'MemberRole' });
registerEnumType(MemberStatus, { name: 'MemberStatus' });

export const MemberSchema = new Schema(
  {
    memberRole: {
      type: String,
      enum: MemberRole,
      default: MemberRole.USER,
      required: true,
    },
    memberStatus: {
      type: String,
      enum: MemberStatus,
      default: MemberStatus.ACTIVE,
      required: true,
    },
    memberEmail: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      required: true,
    },
    memberPassword: { type: String, required: true, select: false },
    memberNick: { type: String, required: true },
    memberFullName: String,
    memberPhone: String,
    memberImage: String,
    memberCountry: String,
    memberPreferredLanguage: {
      type: String,
      enum: Locale,
      default: DEFAULT_LOCALE,
    },
    memberBookings: { type: Number, default: 0, required: true },
    memberReviews: { type: Number, default: 0, required: true },
    memberFavorites: { type: Number, default: 0, required: true },
    lastLoginAt: Date,
    bookingRevision: { type: Number, select: false },
    credentialVersion: {
      type: Number,
      default: 0,
      required: true,
      select: false,
    },
  },
  { timestamps: true },
);
