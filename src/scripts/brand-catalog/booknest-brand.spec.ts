import {
  BrandStatus,
  LocationPrecision,
  PropertyClassification,
} from '../../hotel-brand/brand.enums.js';
import { destinations } from '../destination-data.js';
import { booknestBrand, booknestBranches } from './booknest-brand.js';

describe('BookNest concept portfolio', () => {
  it('declares five unique concepts and places the sole flagship in Seoul', () => {
    expect(booknestBrand).toMatchObject({
      status: BrandStatus.DRAFT,
      isFictional: true,
      media: [],
    });
    expect(booknestBranches.map(({ slug }) => slug)).toEqual([
      'booknest-seoul',
      'booknest-london',
      'booknest-tashkent',
      'booknest-tokyo',
      'booknest-moscow',
    ]);
    expect(booknestBranches.filter(({ flagship }) => flagship)).toMatchObject([
      { slug: 'booknest-seoul', currency: 'KRW' },
    ]);
    for (const branch of booknestBranches) {
      const country = destinations.find(({ code }) => code === branch.country);
      expect(country?.currency).toBe(branch.currency);
      expect(country?.cities.some(([, slug]) => slug === branch.city)).toBe(
        true,
      );
      expect(branch).toMatchObject({
        propertyClassification: PropertyClassification.BRAND_DEMO,
        locationPrecision: LocationPrecision.CITY_LEVEL,
      });
    }
  });
});
