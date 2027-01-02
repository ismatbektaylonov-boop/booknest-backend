import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';
import { CatalogTranslations } from '../i18n/translation.model.js';
import {
  BrandStatus,
  HospitalityMediaCategory,
  HospitalityMediaProvenance,
  HotelExperienceKind,
} from './brand.enums.js';

@ObjectType()
export class HotelBrandDesign {
  @Field() background!: string;
  @Field() secondary!: string;
  @Field() primary!: string;
  @Field() accent!: string;
  @Field() text!: string;
}

@ObjectType()
export class HospitalityMedia {
  @Field() url!: string;
  @Field() alt!: string;
  @Field(() => HospitalityMediaCategory) category!: HospitalityMediaCategory;
  @Field(() => HospitalityMediaProvenance)
  provenance!: HospitalityMediaProvenance;
  @Field() credit!: string;
  @Field(() => String, { nullable: true }) sourceUrl?: string | null;
  @Field(() => String, { nullable: true }) licenseUrl?: string | null;
  @Field(() => String, { nullable: true }) sha256?: string | null;
}

@ObjectType()
export class HotelExperienceSection {
  @Field(() => HotelExperienceKind) kind!: HotelExperienceKind;
  @Field() title!: string;
  @Field() description!: string;
  @Field(() => [HospitalityMedia]) media!: HospitalityMedia[];
}

@ObjectType()
export class HotelBranch {
  @Field(() => ID) brandId!: string;
  @Field() slug!: string;
  @Field() flagship!: boolean;
  @Field(() => Int) displayOrder!: number;
  @Field() architecture!: string;
  @Field() interior!: string;
  @Field() disclosure!: string;
}

@ObjectType()
export class BranchTranslation {
  @Field(() => String, { nullable: true }) architecture?: string | null;
  @Field(() => String, { nullable: true }) interior?: string | null;
  @Field(() => String, { nullable: true }) disclosure?: string | null;
}

@ObjectType()
export class BranchTranslations {
  @Field(() => BranchTranslation, { nullable: true }) en?: BranchTranslation;
  @Field(() => BranchTranslation, { nullable: true }) uz?: BranchTranslation;
  @Field(() => BranchTranslation, { nullable: true }) ko?: BranchTranslation;
  @Field(() => BranchTranslation, { nullable: true }) ru?: BranchTranslation;
  @Field(() => BranchTranslation, { nullable: true }) ja?: BranchTranslation;
}

@ObjectType()
export class ManagedHotelBranch extends HotelBranch {
  @Field(() => BranchTranslations, { nullable: true })
  translations?: BranchTranslations;
}

@ObjectType()
export class ManagedHotelExperienceSection extends HotelExperienceSection {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
}

@ObjectType()
class BrandTranslation {
  @Field(() => String, { nullable: true }) name?: string | null;
  @Field(() => String, { nullable: true }) shortDescription?: string | null;
  @Field(() => String, { nullable: true }) description?: string | null;
  @Field(() => String, { nullable: true }) tagline?: string | null;
  @Field(() => String, { nullable: true }) story?: string | null;
  @Field(() => String, { nullable: true }) philosophy?: string | null;
  @Field(() => String, { nullable: true }) disclosure?: string | null;
}

@ObjectType()
class BrandTranslations {
  @Field(() => BrandTranslation, { nullable: true }) en?: BrandTranslation;
  @Field(() => BrandTranslation, { nullable: true }) uz?: BrandTranslation;
  @Field(() => BrandTranslation, { nullable: true }) ko?: BrandTranslation;
  @Field(() => BrandTranslation, { nullable: true }) ru?: BrandTranslation;
  @Field(() => BrandTranslation, { nullable: true }) ja?: BrandTranslation;
}

@ObjectType()
export class HotelBrand extends CatalogRecord {
  @Field() slug!: string;
  @Field() name!: string;
  @Field() shortDescription!: string;
  @Field() description!: string;
  @Field() tagline!: string;
  @Field() story!: string;
  @Field() philosophy!: string;
  @Field(() => String, { nullable: true }) disclosure?: string | null;
  @Field() isFictional!: boolean;
  @Field(() => BrandStatus) status!: BrandStatus;
  @Field(() => HotelBrandDesign) design!: HotelBrandDesign;
  @Field(() => [HospitalityMedia]) media!: HospitalityMedia[];
}

@ObjectType()
export class ManagedHotelBrand extends HotelBrand {
  @Field(() => BrandTranslations, { nullable: true })
  translations?: BrandTranslations;
}

@ObjectType()
export class HotelBrandPage extends CatalogPage {
  @Field(() => [HotelBrand]) items!: HotelBrand[];
}

@ObjectType()
export class ManagedHotelBrandPage extends CatalogPage {
  @Field(() => [ManagedHotelBrand]) items!: ManagedHotelBrand[];
}
