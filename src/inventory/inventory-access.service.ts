import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ClientSession, PipelineStage, Types } from 'mongoose';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { objectId } from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import { HotelSchema, type HotelRecord } from '../hotel/hotel.schema.js';
import { MemberRole, MemberStatus } from '../member/member.schema.js';

@Injectable()
export class InventoryAccessService {
  constructor(private readonly database: DatabaseService) {}

  requireAdmin(actor: AuthenticatedSession) {
    if (
      actor.member.memberRole !== MemberRole.ADMIN ||
      actor.member.memberStatus !== MemberStatus.ACTIVE
    ) {
      throw new ForbiddenException();
    }
  }

  private scope(actor: AuthenticatedSession) {
    if (actor.member.memberStatus === MemberStatus.ACTIVE) {
      if (actor.member.memberRole === MemberRole.ADMIN) return {};
      if (actor.member.memberRole === MemberRole.MANAGER)
        return { managerId: objectId(actor.member._id) };
    }
    throw new ForbiddenException();
  }

  ownedHotels(actor: AuthenticatedSession): PipelineStage.FacetPipelineStage[] {
    const scope = this.scope(actor);
    if (!scope.managerId) return [];
    return [
      {
        $lookup: {
          from: 'hotels',
          localField: 'hotelId',
          foreignField: '_id',
          as: 'ownedHotel',
          pipeline: [{ $match: scope }, { $project: { _id: 1 } }],
        },
      },
      { $match: { 'ownedHotel.0': { $exists: true } } },
      { $unset: 'ownedHotel' },
    ];
  }

  async write<T>(
    actor: AuthenticatedSession,
    hotelId: Types.ObjectId,
    operation: (hotel: HotelRecord, session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const scope = this.scope(actor);
    const model = await this.database.getModel('Hotel', HotelSchema);
    return model.db.transaction(async (session) => {
      // Hotel assignment and inventory writes contend on the same document.
      const hotel = await model
        .findOneAndUpdate(
          { _id: hotelId, ...scope },
          { $inc: { revision: 1 } },
          { session, returnDocument: 'after', timestamps: false },
        )
        .lean<HotelRecord>();
      if (!hotel) throw new NotFoundException('Hotel not found');
      if (hotel.hotelStatus === HotelStatus.ARCHIVED)
        throw new ConflictException(
          'Restore the hotel before editing inventory',
        );
      return operation(hotel, session);
    });
  }
}
