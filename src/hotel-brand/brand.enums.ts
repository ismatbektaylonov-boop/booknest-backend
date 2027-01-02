import { registerEnumType } from '@nestjs/graphql';

export enum BrandStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum PropertyClassification {
  EXTERNAL_CATALOG = 'EXTERNAL_CATALOG',
  BRAND_DEMO = 'BRAND_DEMO',
  MANAGED_PROPERTY = 'MANAGED_PROPERTY',
}

export enum LocationPrecision {
  EXACT = 'EXACT',
  CITY_LEVEL = 'CITY_LEVEL',
  UNSPECIFIED = 'UNSPECIFIED',
}

export enum HotelExperienceKind {
  OVERVIEW = 'OVERVIEW',
  ACCOMMODATION = 'ACCOMMODATION',
  DINING = 'DINING',
  WELLNESS_SPA = 'WELLNESS_SPA',
  EXPERIENCES = 'EXPERIENCES',
  MEETINGS_EVENTS = 'MEETINGS_EVENTS',
  GALLERY = 'GALLERY',
  DESTINATION_GUIDE = 'DESTINATION_GUIDE',
  HOTEL_INFORMATION = 'HOTEL_INFORMATION',
}

export enum HospitalityMediaCategory {
  BRAND_IDENTITY = 'BRAND_IDENTITY',
  EXTERIOR_DAY = 'EXTERIOR_DAY',
  EXTERIOR_NIGHT = 'EXTERIOR_NIGHT',
  LOBBY_RECEPTION = 'LOBBY_RECEPTION',
  GUEST_ROOMS = 'GUEST_ROOMS',
  SUITES = 'SUITES',
  RESTAURANT = 'RESTAURANT',
  LOUNGE = 'LOUNGE',
  SPA = 'SPA',
  SWIMMING_POOL = 'SWIMMING_POOL',
  FITNESS = 'FITNESS',
  MEETINGS_EVENTS = 'MEETINGS_EVENTS',
  ARCHITECTURE_CULTURE = 'ARCHITECTURE_CULTURE',
}

export enum HospitalityMediaProvenance {
  AI_GENERATED_CONCEPT = 'AI_GENERATED_CONCEPT',
  LICENSED_PHOTOGRAPH = 'LICENSED_PHOTOGRAPH',
}

registerEnumType(BrandStatus, { name: 'BrandStatus' });
registerEnumType(PropertyClassification, { name: 'PropertyClassification' });
registerEnumType(LocationPrecision, { name: 'LocationPrecision' });
registerEnumType(HotelExperienceKind, { name: 'HotelExperienceKind' });
registerEnumType(HospitalityMediaCategory, {
  name: 'HospitalityMediaCategory',
});
registerEnumType(HospitalityMediaProvenance, {
  name: 'HospitalityMediaProvenance',
});
