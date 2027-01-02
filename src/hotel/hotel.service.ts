import type { SetHotelBrandBranchInput } from '../hotel-brand/brand.dto.js';
import {
  BrandStatus,
  HospitalityMediaProvenance,
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import { validateHospitalityMedia } from '../hotel-brand/brand-media.js';
import { BRANCH_TEXT, HotelBrandSchema } from '../hotel-brand/brand.schema.js';
import { InventoryAccessService } from '../inventory/inventory-access.service.js';
import { RoomTypeSchema } from '../room-type/room-type.schema.js';
import { locationChanges } from './property-location.js';
import { LocalMediaStorage } from '../media/local-media.storage.js';
import { protectReservedInventory } from '../inventory/reservation-protection.js';
import type { Locale } from '../i18n/locale.js';
import {
  CATALOG_TEXT,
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
import { hotelPublicationIssues, validGallery } from './hotel.validation.js';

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
  'hotelEmail',
  'hotelPhone',
  'hotelWebsite',
  'hotelCheckIn',
  'hotelCheckOut',
  'hotelFeatured',
] as const;

@Injectable()
export class HotelService {
  constructor(
    private readonly database: DatabaseService,
    private readonly media: LocalMediaStorage,
    private readonly inventory: InventoryAccessService,
  ) {}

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
        .select('cityTimezone cityLongitude cityLatitude')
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
    return city;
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
    hotel: Parameters<typeof hotelPublicationIssues>[0],
  ) {
    const [issue] = hotelPublicationIssues(hotel);
    if (issue) throw new BadRequestException(issue);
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
    if (input.experienceSections !== undefined)
      throw new BadRequestException(
        'Assign the draft to a brand before editing experience sections',
      );
    const hotelSlug = makeSlug(input.hotelName);
    await this.media.requireLocalImages(input.hotelImages, 'hotels', hotelSlug);
    const ids = {
      countryId: objectId(input.countryId),
      cityId: objectId(input.cityId),
      categoryId: objectId(input.categoryId),
    };
    const hotelAmenities = input.hotelAmenities?.map(objectId) ?? [];
    const [model, city] = await Promise.all([
      this.model(),
      this.destination(ids, false),
      this.verifyAmenities(hotelAmenities, false),
    ]);
    const hotel = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, adminFields),
        ...locationChanges(input),
        propertyClassification: PropertyClassification.EXTERNAL_CATALOG,
        translations: translationsForInsert(input.translations, HOTEL_TEXT),
        ...ids,
        hotelAmenities,
        hotelSlug,
      }),
      'Hotel slug already exists',
    );
    return this.managedResponse(hotel.toObject(), city);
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

  brandList(brandId: Types.ObjectId, input: HotelListInput, locale: Locale) {
    return this.page(
      input,
      {
        ...hotelFilters(input, HotelStatus.ACTIVE, input.featured, locale),
        brandId,
      },
      true,
      locale,
      input.sort ? hotelSort(input.sort) : { 'branch.displayOrder': 1, _id: 1 },
    );
  }

  async flagship(brandId: Types.ObjectId, locale: Locale) {
    const model = await this.model();
    const [hotel] = await model.aggregate<HotelViewRecord>([
      {
        $match: {
          brandId,
          'branch.flagship': true,
          hotelStatus: HotelStatus.ACTIVE,
        },
      },
      ...publicDestinations(),
      ...publicAmenities(),
      { $limit: 1 },
    ]);
    return hotel ? localizedHotel(hotel, locale) : null;
  }

  adminList(input: ManagedHotelListInput, locale?: Locale) {
    return this.page(
      input,
      hotelFilters(input, input.status, input.featured, locale),
      false,
    );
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
    sort = hotelSort(input.sort),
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
      { $sort: sort },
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
  ) {
    const { model, scope, hotel } = current;
    const next = await rejectDuplicate(
      model
        .findOneAndUpdate(
          { ...scope, revision: hotel.revision },
          { ...changes, $inc: { revision: 1 } },
          { returnDocument: 'after', runValidators: true },
        )
        .lean<HotelRecord>(),
      'The branch slug or flagship is already assigned for this brand',
    );
    if (!next)
      throw new ConflictException(
        'Hotel changed while processing the request; retry',
      );
    const cities = await this.database.getModel('City', CitySchema);
    const city = await cities
      .findById(next.cityId)
      .select('cityTimezone cityLongitude cityLatitude')
      .lean();
    return this.managedResponse(next, city);
  }

  private managedResponse(
    hotel: HotelRecord,
    city?: {
      cityTimezone: string;
      cityLongitude: number;
      cityLatitude: number;
    } | null,
  ) {
    return toHotel({
      ...hotel,
      hotelTimezone: city?.cityTimezone,
      cityMarker: city
        ? {
            type: 'Point',
            coordinates: [city.cityLongitude, city.cityLatitude],
          }
        : null,
    });
  }

  async setBrandBranch(
    actor: AuthenticatedSession,
    id: string,
    input: SetHotelBrandBranchInput,
  ) {
    this.inventory.requireAdmin(actor);
    const brandId = objectId(input.brandId);
    const [brands, types, hotels] = await Promise.all([
      this.database.getModel('HotelBrand', HotelBrandSchema),
      this.database.getModel('RoomType', RoomTypeSchema),
      this.model(),
    ]);
    const hotelId = objectId(id);
    await rejectDuplicate(
      this.inventory.write(actor, hotelId, async (hotel, session) => {
        if (
          hotel.hotelStatus !== HotelStatus.DRAFT ||
          hotel.hotelCatalogKey ||
          hotel.propertyClassification ===
            PropertyClassification.MANAGED_PROPERTY ||
          hotel.hotelAddress ||
          hotel.hotelLocation ||
          hotel.hotelEmail ||
          hotel.hotelPhone ||
          hotel.hotelWebsite
        )
          throw new BadRequestException(
            'Use a draft concept with no physical address, coordinates, or operational contact details',
          );
        if (
          !(await brands
            .exists({
              _id: brandId,
              isFictional: true,
              status: { $ne: BrandStatus.ARCHIVED },
            })
            .session(session))
        )
          throw new BadRequestException('Select an existing fictional brand');
        if (
          hotel.branch &&
          (hotel.branch.slug !== input.slug || !hotel.brandId?.equals(brandId))
        )
          throw new ConflictException(
            'The branch slug and brand affiliation are stable after assignment',
          );
        if (
          !hotel.branch &&
          (hotel.hotelImages.length ||
            (await types.exists({ hotelId }).session(session)))
        )
          throw new ConflictException(
            'Assign the brand before creating inventory',
          );
        const { brandId: _id, translations, ...branch } = input;
        const translated = translationsForInsert(translations, BRANCH_TEXT);
        await hotels.updateOne(
          { _id: hotelId },
          {
            $set: {
              brandId,
              propertyClassification: PropertyClassification.BRAND_DEMO,
              locationPrecision: LocationPrecision.CITY_LEVEL,
              branch: {
                ...branch,
                translations: Object.fromEntries(
                  ['en', 'uz', 'ko', 'ru', 'ja'].flatMap((locale) => {
                    const existing =
                      hotel.branch?.translations?.[locale as Locale];
                    const edits = translated?.[locale as Locale];
                    return existing || edits
                      ? [[locale, { ...existing, ...edits }]]
                      : [];
                  }),
                ),
              },
            },
          },
          { session, runValidators: true },
        );
      }),
      'The branch slug or flagship is already assigned for this brand',
    );
    return this.adminById(id);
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
      : {
          ...allowedUpdate(input, adminFields),
          ...locationChanges(input, current.hotel),
        };
    if (input.hotelAmenities !== undefined) {
      const amenityIds = input.hotelAmenities.map(objectId);
      await this.verifyAmenities(amenityIds, active);
      fields.hotelAmenities = amenityIds;
    }
    if (
      current.hotel.propertyClassification ===
        PropertyClassification.BRAND_DEMO &&
      (input.hotelAddress ||
        input.hotelEmail ||
        input.hotelPhone ||
        input.hotelWebsite)
    )
      throw new BadRequestException(
        'Fictional branches cannot claim a physical address or operational contact',
      );
    if (input.experienceSections !== undefined) {
      if (!current.hotel.brandId)
        throw new BadRequestException(
          'Experience sections require a brand property',
        );
      if (
        new Set(input.experienceSections.map(({ kind }) => kind)).size !==
        input.experienceSections.length
      )
        throw new BadRequestException(
          'Each experience section kind must be unique',
        );
      fields.experienceSections = await Promise.all(
        input.experienceSections.map(async (section) => {
          await validateHospitalityMedia(
            this.media,
            section.media ?? [],
            'hotels',
            current.hotel.hotelSlug,
          );
          return {
            ...allowedUpdate(section, ['kind', 'title', 'description']),
            media: section.media ?? [],
            translations: translationsForInsert(
              section.translations,
              CATALOG_TEXT,
            ),
          };
        }),
      );
    }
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
      ) {
        await protectReservedInventory(this.database, {
          hotelId: current.hotel._id,
        });
        if (
          current.hotel.propertyClassification !==
            PropertyClassification.BRAND_DEMO &&
          !input.hotelLocationSource &&
          input.locationPrecision !== LocationPrecision.CITY_LEVEL
        ) {
          if (input.locationPrecision === LocationPrecision.EXACT)
            throw new BadRequestException(
              'Provide location evidence for the new destination',
            );
          fields.locationPrecision = LocationPrecision.UNSPECIFIED;
          fields.hotelLocationSource = null;
        }
      }
      await this.destination(destination, active);
      Object.assign(fields, destination);
    }
    if (active) {
      this.assertPublishable({ ...current.hotel, ...fields });
      await this.assertBrandPublishable({ ...current.hotel, ...fields });
    }
    await this.media.requireLocalImages(
      input.hotelImages ?? (active ? current.hotel.hotelImages : undefined),
      'hotels',
      current.hotel.hotelSlug,
    );
    return this.write(
      current,
      translationUpdate(
        fields,
        input.translations,
        managerId ? HOTEL_MANAGER_TEXT : HOTEL_TEXT,
      ),
    );
  }

  private async assertBrandPublishable(hotel: HotelRecord) {
    if (
      hotel.propertyClassification === PropertyClassification.MANAGED_PROPERTY
    )
      throw new BadRequestException(
        'Managed properties are reserved for a later release',
      );
    if (hotel.propertyClassification !== PropertyClassification.BRAND_DEMO)
      return;
    const brands = await this.database.getModel('HotelBrand', HotelBrandSchema);
    if (
      !hotel.brandId ||
      !hotel.branch?.disclosure ||
      !(await brands.exists({
        _id: hotel.brandId,
        status: BrandStatus.ACTIVE,
        isFictional: true,
      }))
    )
      throw new BadRequestException(
        'A concept requires a public fictional brand and a concept disclosure',
      );
    const concepts =
      hotel.experienceSections
        ?.flatMap((section) => section.media)
        .filter(
          (image) =>
            image.provenance ===
            HospitalityMediaProvenance.AI_GENERATED_CONCEPT,
        ) ?? [];
    const gallery = hotel.hotelImages.flatMap(({ url }) => {
      const source = concepts.find((image) => image.url === url);
      return source ? [source] : [];
    });
    if (gallery.length !== hotel.hotelImages.length)
      throw new BadRequestException(
        'The concept gallery requires matching provenance for every image',
      );
    await validateHospitalityMedia(
      this.media,
      gallery,
      'hotels',
      hotel.hotelSlug,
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
    if (next === HotelStatus.ACTIVE) {
      this.assertPublishable(current.hotel);
      await this.assertBrandPublishable(current.hotel);
      await this.media.requireLocalImages(
        current.hotel.hotelImages,
        'hotels',
        current.hotel.hotelSlug,
      );
      await Promise.all([
        this.destination(current.hotel, true),
        this.verifyAmenities(current.hotel.hotelAmenities, true),
        current.hotel.managerId
          ? this.verifyManager(current.hotel.managerId)
          : undefined,
      ]);
    }
    return this.write(current, { $set: { hotelStatus: next } });
  }
}
