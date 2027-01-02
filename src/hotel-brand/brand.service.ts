import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CatalogSort } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  objectId,
  rejectDuplicate,
  validatedSlug,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import type { Locale } from '../i18n/locale.js';
import {
  localizedFields,
  localizedSearch,
  translationsForInsert,
  translationUpdate,
} from '../i18n/translated-text.js';
import { LocalMediaStorage } from '../media/local-media.storage.js';
import type {
  CreateHotelBrandInput,
  ManagedHotelBrandListInput,
  UpdateHotelBrandInput,
} from './brand.dto.js';
import { BrandStatus } from './brand.enums.js';
import { validateHospitalityMedia } from './brand-media.js';
import {
  BRAND_TEXT,
  HotelBrandSchema,
  type HotelBrandRecord,
} from './brand.schema.js';

function toBrand(
  { _id, revision: _revision, ...brand }: HotelBrandRecord,
  locale?: Locale,
) {
  const record = { ...brand, _id: _id.toHexString() };
  return locale
    ? localizedFields(record, locale, {
        name: 'name',
        shortDescription: 'shortDescription',
        description: 'description',
        tagline: 'tagline',
        story: 'story',
        philosophy: 'philosophy',
        disclosure: 'disclosure',
      })
    : record;
}

@Injectable()
export class HotelBrandService {
  constructor(
    private readonly database: DatabaseService,
    private readonly media: LocalMediaStorage,
  ) {}

  private model() {
    return this.database.getModel('HotelBrand', HotelBrandSchema);
  }

  async list(input: ManagedHotelBrandListInput, locale?: Locale) {
    const brands = await this.model();
    const status = locale ? BrandStatus.ACTIVE : input.status;
    const filter = {
      ...(status && { status }),
      ...localizedSearch(
        input.search,
        locale,
        ['name', 'slug', 'description'],
        [''],
        ['name', 'description'],
      ),
    };
    const sorts: Record<CatalogSort, Record<string, 1 | -1>> = {
      [CatalogSort.NEWEST]: { createdAt: -1, _id: 1 },
      [CatalogSort.NAME_ASC]: { name: 1, _id: 1 },
      [CatalogSort.NAME_DESC]: { name: -1, _id: 1 },
    };
    const [page] = await brands.aggregate<{
      items: HotelBrandRecord[];
      counts: { total: number }[];
    }>([
      { $match: filter },
      { $sort: sorts[input.sort ?? CatalogSort.NAME_ASC] },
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
      items: page.items.map((row) => toBrand(row, locale)),
      total: page.counts[0]?.total ?? 0,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  async active(slug: string) {
    const brands = await this.model();
    const brand = await brands
      .findOne({ slug: validatedSlug(slug), status: BrandStatus.ACTIVE })
      .lean<HotelBrandRecord>();
    if (!brand) throw new NotFoundException('Hotel brand not found');
    return brand;
  }

  async publicBrand(slug: string, locale: Locale) {
    return toBrand(await this.active(slug), locale);
  }

  private async current(id: string) {
    const brands = await this.model();
    const brand = await brands.findById(objectId(id)).lean<HotelBrandRecord>();
    if (!brand) throw new NotFoundException('Hotel brand not found');
    return { brands, brand };
  }

  async adminBrand(id: string) {
    return toBrand((await this.current(id)).brand);
  }

  async create(input: CreateHotelBrandInput) {
    const { translations, ...fields } = input;
    this.requireDisclosure(fields);
    await validateHospitalityMedia(
      this.media,
      input.media ?? [],
      'brands',
      input.slug,
    );
    const brands = await this.model();
    const brand = await rejectDuplicate(
      brands.create({
        ...fields,
        translations: translationsForInsert(translations, BRAND_TEXT),
      }),
      'Hotel brand slug already exists',
    );
    return toBrand(brand.toObject());
  }

  async update(id: string, input: UpdateHotelBrandInput) {
    const current = await this.current(id);
    const { brand } = current;
    if (brand.status === BrandStatus.ARCHIVED)
      throw new ConflictException('Restore the brand before editing it');
    const fields = allowedUpdate(input, [...BRAND_TEXT, 'media', 'design']);
    this.requireDisclosure({ ...brand, ...fields });
    if (input.media)
      await validateHospitalityMedia(
        this.media,
        input.media,
        'brands',
        brand.slug,
      );
    return this.write(
      current,
      translationUpdate(fields, input.translations, BRAND_TEXT).$set,
    );
  }

  async changeStatus(id: string, next: BrandStatus) {
    const current = await this.current(id);
    const { brand } = current;
    const permitted: Record<BrandStatus, BrandStatus[]> = {
      [BrandStatus.DRAFT]: [BrandStatus.ACTIVE, BrandStatus.ARCHIVED],
      [BrandStatus.ACTIVE]: [BrandStatus.INACTIVE, BrandStatus.ARCHIVED],
      [BrandStatus.INACTIVE]: [BrandStatus.ACTIVE, BrandStatus.ARCHIVED],
      [BrandStatus.ARCHIVED]: [BrandStatus.DRAFT],
    };
    if (!permitted[brand.status].includes(next))
      throw new ConflictException('Invalid brand status transition');
    if (next === BrandStatus.ACTIVE) {
      this.requireDisclosure(brand);
      await validateHospitalityMedia(
        this.media,
        brand.media,
        'brands',
        brand.slug,
      );
    }
    return this.write(current, { status: next });
  }

  private requireDisclosure(
    brand: Pick<HotelBrandRecord, 'isFictional' | 'disclosure'>,
  ) {
    if (brand.isFictional && !brand.disclosure)
      throw new BadRequestException(
        'A fictional brand requires a concept disclosure',
      );
  }

  private async write(
    { brands, brand }: Awaited<ReturnType<HotelBrandService['current']>>,
    changes: Record<string, unknown>,
  ) {
    const next = await brands
      .findOneAndUpdate(
        { _id: brand._id, revision: brand.revision },
        { $set: changes, $inc: { revision: 1 } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<HotelBrandRecord>();
    if (!next)
      throw new ConflictException(
        'Hotel brand changed while processing the request',
      );
    return toBrand(next);
  }
}
