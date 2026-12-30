import { protectReservedInventory } from '../inventory/reservation-protection.js';
import type { Locale } from '../i18n/locale.js';
import {
  HOTEL_TEXT,
  HOTEL_MANAGER_TEXT,
  translationsForInsert,
  translationUpdate,
} from '../i18n/translated-text.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PipelineStage, QueryFilter, Types } from 'mongoose';
import { AmenitySchema } from '../amenity/amenity.schema.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { CategorySchema } from '../category/category.schema.js';
import { CitySchema } from '../city/city.schema.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  makeSlug,
  objectId,
  rejectDuplicate,
  validatedSlug,
} from '../common/catalog/catalog.js';
import { CountrySchema } from '../country/country.schema.js';
import { DatabaseService } from '../database/database.service.js';
import {
  MemberRole,
  MemberSchema,
  MemberStatus,
} from '../member/member.schema.js';
import type {
  CreateHotelInput,
  HotelListInput,
  ManagedHotelListInput,
  UpdateHotelByAdminInput,
  UpdateMyHotelInput,
} from './hotel.dto.js';
import { HotelStatus } from './hotel.enums.js';
import {
  hotelFilters,
  hotelSort,
  localizedHotel,
  publicAmenities,
  publicDestinations,
  toHotel,
  withCity,
  type HotelViewRecord,
} from './hotel.queries.js';
import { HotelSchema, type HotelRecord } from './hotel.schema.js';
import { validGallery } from './hotel.validation.js';

const managerFields = [
  'hotelDescription',
  'hotelImages',
  'hotelAmenities',
  'hotelPolicies',
] as const;
const adminFields = [
  ...managerFields,
  'hotelName',
  'hotelStars',
  'countryId',
  'cityId',
  'categoryId',
  'hotelAddress',
  'hotelLocation',
  'hotelEmail',
  'hotelPhone',
  'hotelWebsite',
  'hotelCheckIn',
  'hotelCheckOut',
  'hotelFeatured',
] as const;

@Injectable()
export class HotelService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Hotel', HotelSchema);
  }

  private async destination(
    ids: {
      countryId: Types.ObjectId;
      cityId: Types.ObjectId;
      categoryId: Types.ObjectId;
    },
    active: boolean,
  ) {
    const [countries, cities, categories] = await Promise.all([
      this.database.getModel('Country', CountrySchema),
      this.database.getModel('City', CitySchema),
      this.database.getModel('Category', CategorySchema),
    ]);
    const [country, city, category] = await Promise.all([
      countries.exists({
        _id: ids.countryId,
        ...(active && { countryStatus: CatalogStatus.ACTIVE }),
      }),
      cities
        .findOne({
          _id: ids.cityId,
          countryId: ids.countryId,
          ...(active && { cityStatus: CatalogStatus.ACTIVE }),
        })
        .select('cityTimezone')
        .lean(),
      categories.exists({
        _id: ids.categoryId,
        ...(active && { categoryStatus: CatalogStatus.ACTIVE }),
      }),
    ]);
    if (!country)
      throw new BadRequestException('Country is missing or unavailable');
    if (!city)
      throw new BadRequestException(
        'City is unavailable or does not belong to the selected country',
      );
    if (!category)
      throw new BadRequestException('Category is missing or unavailable');
    return city.cityTimezone;
  }

  private async verifyAmenities(ids: Types.ObjectId[], active: boolean) {
    if (!ids.length) return;
    if (new Set(ids.map((id) => id.toHexString())).size !== ids.length) {
      throw new BadRequestException('Hotel amenities must be unique');
    }
    const amenities = await this.database.getModel('Amenity', AmenitySchema);
    const count = await amenities.countDocuments({
      _id: { $in: ids },
      ...(active && { amenityStatus: CatalogStatus.ACTIVE }),
    });
    if (count !== ids.length)
      throw new BadRequestException(
        'One or more amenities are missing or unavailable',
      );
  }

  private async verifyManager(id: Types.ObjectId) {
    const members = await this.database.getModel('Member', MemberSchema);
    if (
      !(await members.exists({
        _id: id,
        memberRole: MemberRole.MANAGER,
        memberStatus: MemberStatus.ACTIVE,
      }))
    ) {
      throw new BadRequestException(
        'Assigned member must be an active manager',
      );
    }
  }

  private assertPublishable(
    hotel: Pick<
      HotelRecord,
      | 'hotelDescription'
      | 'hotelAddress'
      | 'hotelLocation'
      | 'hotelImages'
      | 'hotelCheckIn'
      | 'hotelCheckOut'
    >,
  ) {
    if (
      !hotel.hotelDescription ||
      !hotel.hotelAddress ||
      !hotel.hotelLocation ||
      !hotel.hotelCheckIn ||
      !hotel.hotelCheckOut
    ) {
      throw new BadRequestException(
        'Publication requires a description, address, location, and check-in and check-out times',
      );
    }
    const cover = hotel.hotelImages.find((image) => image.isCover);
    if (
      !cover ||
      !cover.url.startsWith('https://') ||
      !validGallery(hotel.hotelImages)
    ) {
      throw new BadRequestException(
        'Publication requires one HTTPS cover image',
      );
    }
  }

  private validateImages(images?: UpdateMyHotelInput['hotelImages']) {
    if (images && !validGallery(images)) {
      throw new BadRequestException(
        'Images must have unique URLs and at most one cover',
      );
    }
  }

  async create(input: CreateHotelInput) {
    this.validateImages(input.hotelImages);
    const ids = {
      countryId: objectId(input.countryId),
      cityId: objectId(input.cityId),
      categoryId: objectId(input.categoryId),
    };
    const hotelAmenities = input.hotelAmenities?.map(objectId) ?? [];
    const [model, hotelTimezone] = await Promise.all([
      this.model(),
      this.destination(ids, false),
      this.verifyAmenities(hotelAmenities, false),
    ]);
    const hotel = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, adminFields),
        translations: translationsForInsert(input.translations, HOTEL_TEXT),
        ...ids,
        hotelAmenities,
        hotelSlug: makeSlug(input.hotelName),
      }),
      'Hotel slug already exists',
    );
    return toHotel({ ...hotel.toObject(), hotelTimezone });
  }

  publicList(
    input: HotelListInput,
    locale: Locale,
    featured = input.featured,
    scope?: Partial<
      Record<'countryId' | 'cityId' | 'categoryId', Types.ObjectId>
    >,
  ) {
    return this.page(
      input,
      {
        ...hotelFilters(input, HotelStatus.ACTIVE, featured, locale),
        ...scope,
      },
      true,
      locale,
    );
  }

  adminList(input: ManagedHotelListInput) {
    return this.page(input, hotelFilters(input, input.status), false);
  }

  managerList(owner: AuthenticatedSession, input: ManagedHotelListInput) {
    return this.page(
      input,
      {
        ...hotelFilters(input, input.status),
        managerId: this.managerId(owner),
      },
      false,
    );
  }

  private async page(
    input: HotelListInput,
    filter: QueryFilter<HotelRecord>,
    publicView: boolean,
    locale?: Locale,
  ) {
    const model = await this.model();
    const projection = publicView ? publicAmenities() : withCity();
    const matchAmenities = publicView && !!input.amenityIds?.length;
    const items: PipelineStage.FacetPipelineStage[] = [
      { $skip: (input.page - 1) * input.pageSize },
      { $limit: input.pageSize },
    ];
    // These stages are also valid within a facet; keep display-only lookups on the requested page.
    if (!matchAmenities) items.push(...projection);
    const [result] = await model.aggregate<{
      items: HotelViewRecord[];
      counts: { total: number }[];
    }>([
      { $match: filter },
      { $sort: hotelSort(input.sort) },
      ...(publicView ? publicDestinations() : []),
      ...(matchAmenities ? publicAmenities(input.amenityIds) : []),
      { $facet: { items, counts: [{ $count: 'total' }] } },
    ]);
    return {
      items: result.items.map((row) =>
        locale ? localizedHotel(row, locale) : toHotel(row),
      ),
      total: result.counts[0]?.total ?? 0,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  async publicBySlug(slug: string, locale: Locale) {
    const model = await this.model();
    const [hotel] = await model.aggregate<HotelViewRecord>([
      {
        $match: {
          hotelSlug: validatedSlug(slug),
          hotelStatus: HotelStatus.ACTIVE,
        },
      },
      ...publicDestinations(),
      ...publicAmenities(),
      { $limit: 1 },
    ]);
    if (!hotel) throw new NotFoundException('Hotel not found');
    return localizedHotel(hotel, locale);
  }

  async adminById(id: string) {
    const model = await this.model();
    const [hotel] = await model.aggregate<HotelViewRecord>([
      { $match: { _id: objectId(id) } },
      ...withCity(),
      { $limit: 1 },
    ]);
    if (!hotel) throw new NotFoundException('Hotel not found');
    return toHotel(hotel);
  }

  private managerId(owner: AuthenticatedSession) {
    if (
      owner.member.memberRole !== MemberRole.MANAGER ||
      owner.member.memberStatus !== MemberStatus.ACTIVE
    ) {
      throw new ForbiddenException('An active manager is required');
    }
    return objectId(owner.member._id);
  }

  private async current(id: string, managerId?: Types.ObjectId) {
    const model = await this.model();
    const scope = { _id: objectId(id), ...(managerId && { managerId }) };
    const hotel = await model.findOne(scope).lean<HotelRecord>();
    if (!hotel) throw new NotFoundException('Hotel not found');
    return { model, scope, hotel };
  }

  private async write(
    current: Awaited<ReturnType<HotelService['current']>>,
    changes: ReturnType<typeof translationUpdate>,
    knownTimezone?: string,
  ) {
    const { model, scope, hotel } = current;
    const next = await model
      .findOneAndUpdate(
        { ...scope, revision: hotel.revision },
        { ...changes, $inc: { revision: 1 } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<HotelRecord>();
    if (!next)
      throw new ConflictException(
        'Hotel changed while processing the request; retry',
      );
    const hotelTimezone = knownTimezone ?? (await this.timezone(next.cityId));
    return toHotel({ ...next, hotelTimezone });
  }

  private async timezone(id: Types.ObjectId) {
    const cities = await this.database.getModel('City', CitySchema);
    return (await cities.findById(id).select('cityTimezone').lean())
      ?.cityTimezone;
  }

  updateByAdmin(id: string, input: UpdateHotelByAdminInput) {
    return this.update(id, input);
  }

  updateByManager(
    owner: AuthenticatedSession,
    id: string,
    input: UpdateMyHotelInput,
  ) {
    return this.update(id, input, this.managerId(owner));
  }

  private async update(
    id: string,
    input: UpdateHotelByAdminInput,
    managerId?: Types.ObjectId,
  ) {
    const current = await this.current(id, managerId);
    if (current.hotel.hotelStatus === HotelStatus.ARCHIVED)
      throw new ConflictException('Restore the hotel before editing it');
    const active = current.hotel.hotelStatus === HotelStatus.ACTIVE;
    this.validateImages(input.hotelImages);
    const fields: Record<string, unknown> = managerId
      ? allowedUpdate(input, managerFields)
      : allowedUpdate(input, adminFields);
    if (input.hotelAmenities !== undefined) {
      const amenityIds = input.hotelAmenities.map(objectId);
      await this.verifyAmenities(amenityIds, active);
      fields.hotelAmenities = amenityIds;
    }
    let hotelTimezone: string | undefined;
    if (
      !managerId &&
      (input.countryId !== undefined ||
        input.cityId !== undefined ||
        input.categoryId !== undefined)
    ) {
      const destination = {
        countryId:
          input.countryId === undefined
            ? current.hotel.countryId
            : objectId(input.countryId),
        cityId:
          input.cityId === undefined
            ? current.hotel.cityId
            : objectId(input.cityId),
        categoryId:
          input.categoryId === undefined
            ? current.hotel.categoryId
            : objectId(input.categoryId),
      };
      if (
        !destination.cityId.equals(current.hotel.cityId) ||
        !destination.countryId.equals(current.hotel.countryId)
      )
        await protectReservedInventory(this.database, {
          hotelId: current.hotel._id,
        });
      hotelTimezone = await this.destination(destination, active);
      Object.assign(fields, destination);
    }
    if (active) this.assertPublishable({ ...current.hotel, ...fields });
    return this.write(
      current,
      translationUpdate(
        fields,
        input.translations,
        managerId ? HOTEL_MANAGER_TEXT : HOTEL_TEXT,
      ),
      hotelTimezone,
    );
  }

  async assignManager(id: string, memberId: string | null) {
    const current = await this.current(id);
    if (current.hotel.hotelStatus === HotelStatus.ARCHIVED)
      throw new ConflictException(
        'Restore the hotel before changing its manager',
      );
    const managerId = memberId === null ? null : objectId(memberId);
    if (managerId) await this.verifyManager(managerId);
    return this.write(current, { $set: { managerId } });
  }

  async changeStatus(id: string, next: HotelStatus) {
    const current = await this.current(id);
    const previous = current.hotel.hotelStatus;
    const permitted = {
      [HotelStatus.ACTIVE]: [HotelStatus.DRAFT, HotelStatus.INACTIVE],
      [HotelStatus.INACTIVE]: [HotelStatus.ACTIVE],
      [HotelStatus.ARCHIVED]: [
        HotelStatus.DRAFT,
        HotelStatus.ACTIVE,
        HotelStatus.INACTIVE,
      ],
      [HotelStatus.DRAFT]: [HotelStatus.ARCHIVED],
    };
    if (!permitted[next].includes(previous))
      throw new ConflictException('Invalid hotel status transition');
    if (previous === HotelStatus.ACTIVE)
      await protectReservedInventory(this.database, {
        hotelId: current.hotel._id,
      });
    let hotelTimezone: string | undefined;
    if (next === HotelStatus.ACTIVE) {
      this.assertPublishable(current.hotel);
      [hotelTimezone] = await Promise.all([
        this.destination(current.hotel, true),
        this.verifyAmenities(current.hotel.hotelAmenities, true),
        current.hotel.managerId
          ? this.verifyManager(current.hotel.managerId)
          : undefined,
      ]);
    }
    return this.write(current, { $set: { hotelStatus: next } }, hotelTimezone);
  }
}
