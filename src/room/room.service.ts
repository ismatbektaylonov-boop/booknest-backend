import { protectReservedInventory } from '../inventory/reservation-protection.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ClientSession, Types } from 'mongoose';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import {
  allowedUpdate,
  catalogSort,
  literalSearch,
  objectId,
  rejectDuplicate,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import { InventoryAccessService } from '../inventory/inventory-access.service.js';
import { RoomTypeStatus } from '../room-type/room-type.enums.js';
import { RoomTypeSchema } from '../room-type/room-type.schema.js';
import type {
  CreateRoomInput,
  ManagedRoomListInput,
  UpdateRoomInput,
} from './room.dto.js';
import { RoomStatus } from './room.enums.js';
import { normalizeRoomNumber } from './room-number.js';
import { RoomSchema, type RoomRecord } from './room.schema.js';

function toRoom(record: RoomRecord) {
  const {
    _id,
    hotelId,
    roomTypeId,
    demoSeedKey: _demoSeedKey,
    isDemo,
    ...fields
  } = record;
  return {
    ...fields,
    isDemo: isDemo === true,
    _id: _id.toHexString(),
    hotelId: hotelId.toHexString(),
    roomTypeId: roomTypeId.toHexString(),
  };
}

@Injectable()
export class RoomService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: InventoryAccessService,
  ) {}

  private model() {
    return this.database.getModel('Room', RoomSchema);
  }

  private types() {
    return this.database.getModel('RoomType', RoomTypeSchema);
  }

  private async requireRoomType(
    types: Awaited<ReturnType<RoomService['types']>>,
    hotelId: Types.ObjectId,
    roomTypeId: Types.ObjectId,
    session: ClientSession,
  ) {
    const valid = await types
      .findOne({
        _id: roomTypeId,
        hotelId,
        roomStatus: { $ne: RoomTypeStatus.ARCHIVED },
      })
      .select('isDemo')
      .session(session)
      .lean();
    if (!valid)
      throw new BadRequestException(
        'Room type must exist and belong to the selected hotel',
      );
    return valid.isDemo === true;
  }

  async create(actor: AuthenticatedSession, input: CreateRoomInput) {
    const hotelId = objectId(input.hotelId);
    const roomTypeId = objectId(input.roomTypeId);
    const [model, types] = await Promise.all([this.model(), this.types()]);
    return this.access.write(actor, hotelId, async (_hotel, session) => {
      const isDemo = await this.requireRoomType(
        types,
        hotelId,
        roomTypeId,
        session,
      );
      const [record] = await rejectDuplicate(
        model.create(
          [
            {
              hotelId,
              roomTypeId,
              isDemo,
              roomNumber: normalizeRoomNumber(input.roomNumber),
              roomFloor: input.roomFloor,
            },
          ],
          { session },
        ),
        'Room number already exists for this hotel',
      );
      return toRoom(record.toObject());
    });
  }

  async managedList(actor: AuthenticatedSession, input: ManagedRoomListInput) {
    const model = await this.model();
    const search = literalSearch(input.search);
    const [page] = await model.aggregate<{
      items: RoomRecord[];
      counts: { total: number }[];
    }>([
      {
        $match: {
          ...(input.hotelId && { hotelId: objectId(input.hotelId) }),
          ...(input.roomTypeId && { roomTypeId: objectId(input.roomTypeId) }),
          ...(input.status && { roomStatus: input.status }),
          ...(search && {
            $or: [{ roomNumber: search }, { roomFloor: search }],
          }),
        },
      },
      { $sort: catalogSort('roomNumber', input.sort) },
      ...this.access.ownedHotels(actor),
      {
        $facet: {
          items: [
            { $skip: (input.page - 1) * input.pageSize },
            { $limit: input.pageSize },
          ],
          counts: [{ $count: 'total' }],
        },
      },
    ]);
    return {
      items: page.items.map(toRoom),
      page: input.page,
      pageSize: input.pageSize,
      total: page.counts[0]?.total ?? 0,
    };
  }

  async update(
    actor: AuthenticatedSession,
    id: string,
    input: UpdateRoomInput,
  ) {
    const types = await this.types();
    const roomTypeId =
      input.roomTypeId === undefined ? undefined : objectId(input.roomTypeId);
    return this.change(actor, id, async (room, session) => {
      if (
        roomTypeId &&
        (await this.requireRoomType(
          types,
          room.hotelId,
          roomTypeId,
          session,
        )) !==
          (room.isDemo === true)
      )
        throw new BadRequestException(
          'Demo and regular inventory cannot be mixed',
        );
      return {
        ...allowedUpdate(input, ['roomNumber', 'roomFloor']),
        ...(roomTypeId &&
          !roomTypeId.equals(room.roomTypeId) && { roomTypeId }),
      };
    });
  }

  changeStatus(
    actor: AuthenticatedSession,
    id: string,
    roomStatus: RoomStatus,
  ) {
    return this.change(actor, id, (room) => {
      if (room.roomStatus === roomStatus) return null;
      return { roomStatus };
    });
  }

  private async change(
    actor: AuthenticatedSession,
    id: string,
    fields: (
      room: RoomRecord,
      session: ClientSession,
    ) =>
      Record<string, unknown> | null | Promise<Record<string, unknown> | null>,
  ) {
    const _id = objectId(id);
    const model = await this.model();
    const owner = await model.findById(_id).select('hotelId').lean();
    if (!owner) throw new NotFoundException('Room not found');
    return this.access.write(actor, owner.hotelId, async (_hotel, session) => {
      const scope = { _id, hotelId: owner.hotelId };
      const room = await model.findOne(scope).session(session).lean();
      if (!room) throw new NotFoundException('Room not found');
      if (room.roomStatus === RoomStatus.ARCHIVED)
        throw new ConflictException(
          'Archived rooms cannot be edited or restored',
        );
      const update = await fields(room, session);
      if (!update) return toRoom(room);
      if (
        update.roomTypeId !== undefined ||
        (update.roomStatus && update.roomStatus !== RoomStatus.ACTIVE)
      )
        await protectReservedInventory(
          this.database,
          { hotelId: room.hotelId, allocatedRoomIds: room._id },
          session,
        );
      const saved = await rejectDuplicate(
        model
          .findOneAndUpdate(
            scope,
            { $set: update },
            {
              session,
              returnDocument: 'after',
              runValidators: true,
            },
          )
          .lean(),
        'Room number already exists for this hotel',
      );
      if (!saved) throw new NotFoundException('Room not found');
      return toRoom(saved);
    });
  }
}
