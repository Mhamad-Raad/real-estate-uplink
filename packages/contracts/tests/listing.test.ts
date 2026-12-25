import { describe, expect, it } from 'vitest';
import {
  APPROXIMATE_RADIUS_M,
  canChangeListingStatus,
  factProblems,
  featureListingRequestSchema,
  isPublicStatus,
  listingDetailSchema,
  nextListingStatuses,
  publishProblems,
  setListingPricesRequestSchema,
  staffListingSchema,
  toListingCard,
  toListingDetail,
  toMapPin,
  type StaffListing,
  unfeatureListingRequestSchema,
} from '../src/index.ts';
import { createListingFactory, createSamples, SAMPLE_EPOCH } from '../src/samples/index.ts';

const samples = createSamples();
const context = {
  areas: new Map(samples.areas.map((area) => [area.id, area])),
  now: SAMPLE_EPOCH,
  tourSceneCounts: new Map(samples.tours.map((tour) => [tour.id, tour.scenes.length])),
};
const listing = createListingFactory(1, SAMPLE_EPOCH);
const house = (overrides: Partial<StaffListing> = {}) =>
  listing({
    propertyType: 'house',
    facts: { bedrooms: 3, bathrooms: 2, sizeM2: 200, furnished: false },
    ...overrides,
  });

describe('facts follow the type', () => {
  it('gives only apartments a floor number', () => {
    const facts = { bedrooms: 2, bathrooms: 1, sizeM2: 100, floorNumber: 3, furnished: false };
    expect(factProblems('apartment', facts)).toEqual([]);
    expect(factProblems('house', facts).map(({ path }) => path)).toEqual([['floorNumber']]);
  });

  it('gives apartments no land', () => {
    const facts = { bedrooms: 2, bathrooms: 1, sizeM2: 100, landM2: 200, furnished: false };
    expect(factProblems('apartment', facts).map(({ path }) => path)).toEqual([['landM2']]);
  });

  it('lets farms leave out bedrooms and bathrooms, and nothing else', () => {
    const facts = { sizeM2: 100, landM2: 5_000, furnished: false };
    expect(factProblems('farm', facts)).toEqual([]);
    expect(factProblems('house', facts).map(({ path }) => path)).toEqual([
      ['bedrooms'],
      ['bathrooms'],
    ]);
  });

  it('checks facts and features when parsing a listing', () => {
    expect(staffListingSchema.safeParse(house()).success).toBe(true);
    const doubled = house({ features: ['garden', 'garden'] });
    expect(staffListingSchema.safeParse(doubled).error?.issues[0]?.path).toEqual(['features']);
    const noBedrooms = house({ facts: { bathrooms: 1, sizeM2: 100, furnished: false } });
    expect(staffListingSchema.safeParse(noBedrooms).error?.issues[0]?.path).toEqual([
      'facts',
      'bedrooms',
    ]);
  });

  it('needs the title in Kurdish', () => {
    expect(
      staffListingSchema.safeParse(house({ title: { ckb: ' ', en: 'Only English' } })).success,
    ).toBe(false);
  });

  it('refuses direction overrides and control characters in text', () => {
    expect(staffListingSchema.safeParse(house({ title: { ckb: 'خانوو\u202e' } })).success).toBe(
      false,
    );
    const description = { ckb: 'یەکەم\nدووەم' };
    expect(staffListingSchema.safeParse(house({ description })).success).toBe(true);
    expect(staffListingSchema.safeParse(house({ description: { ckb: 'a\u0007' } })).success).toBe(
      false,
    );
  });
});

describe('status machine', () => {
  const sale = house({
    status: 'published',
    price: { currency: 'USD', official: 100_000, ours: 90_000, terms: { kind: 'cash' } },
  });
  const rent = house({
    status: 'published',
    price: {
      currency: 'USD',
      official: 100_000,
      ours: 90_000,
      terms: { kind: 'rent', period: 'monthly' },
    },
  });

  it('follows the plan from draft to archived', () => {
    expect(nextListingStatuses({ ...sale, status: 'draft' })).toEqual(['in_review', 'archived']);
    expect(nextListingStatuses({ ...sale, status: 'in_review' })).toEqual([
      'published',
      'rejected',
      'archived',
    ]);
    expect(nextListingStatuses({ ...sale, status: 'rejected' })).toEqual(['draft', 'archived']);
    expect(nextListingStatuses({ ...sale, status: 'archived' })).toEqual([]);
  });

  it('ends sales sold and rentals rented', () => {
    expect(canChangeListingStatus(sale, 'sold')).toBe(true);
    expect(canChangeListingStatus(sale, 'rented')).toBe(false);
    expect(canChangeListingStatus(rent, 'rented')).toBe(true);
    expect(canChangeListingStatus(rent, 'sold')).toBe(false);
  });

  it('moves between published and reserved both ways', () => {
    expect(canChangeListingStatus(sale, 'reserved')).toBe(true);
    expect(canChangeListingStatus({ ...sale, status: 'reserved' }, 'published')).toBe(true);
    expect(canChangeListingStatus(sale, 'draft')).toBe(false);
  });

  it('needs five photos and the owner agreement to publish', () => {
    const ready = house();
    expect(publishProblems(ready)).toEqual([]);
    expect(publishProblems({ ...ready, photos: ready.photos.slice(0, 4) })).toEqual(['photos']);
    expect(publishProblems({ ...ready, ownerAgreementMediaId: null })).toEqual(['owner_agreement']);
  });

  it('shows customers only listed, held, sold and rented houses', () => {
    const shown = (['published', 'reserved', 'sold', 'rented'] as const).filter(isPublicStatus);
    const hidden = (['draft', 'in_review', 'rejected', 'archived'] as const).filter(isPublicStatus);
    expect([shown.length, hidden.length]).toEqual([4, 0]);
  });
});

describe('public presenters', () => {
  it('builds nothing for a listing customers may not see', () => {
    expect(toListingCard(house({ status: 'draft', publishedAt: null }), context)).toBeUndefined();
    expect(toListingDetail(house({ status: 'archived' }), context)).toBeUndefined();
  });

  it('hides the exact place and the address when the location is approximate', () => {
    const hidden = house({
      locationPrecision: 'approximate',
      location: { lat: 35.561234, lng: 45.432987 },
      address: { ckb: 'شەقامی سالم، کۆڵانی ٤' },
    });
    const detail = toListingDetail(hidden, context);
    expect(detail?.address).toBeUndefined();
    expect(detail?.location).toMatchObject({
      precision: 'approximate',
      radiusM: APPROXIMATE_RADIUS_M,
    });
    expect(detail?.location.point).not.toEqual(hidden.location);
    expect(toMapPin(hidden, context)?.point).toEqual(detail?.location.point);
  });

  it('gives no pin for a house customers may not see', () => {
    expect(toMapPin(house({ status: 'draft' }), context)).toBeUndefined();
    expect(toMapPin(house({ photos: [] }), context)).toBeUndefined();
  });

  it('keeps the exact place and the address when it is shown', () => {
    const shown = house({ address: { ckb: 'شەقامی سالم' } });
    const detail = toListingDetail(shown, context);
    expect(detail?.location).toEqual({ precision: 'exact', point: shown.location });
    expect(detail?.address).toEqual({ ckb: 'شەقامی سالم' });
  });

  it('marks featured houses only until their end date', () => {
    const featured = house({ featured: { until: '2026-12-21T00:00:00.000Z', rank: 1 } });
    expect(toListingCard(featured, context)?.isFeatured).toBe(true);
    expect(
      toListingCard(featured, { ...context, now: new Date('2026-12-22T00:00:00Z') })?.isFeatured,
    ).toBe(false);
  });

  it('says there is a tour only when it is published', () => {
    const toured = house({ tourId: samples.tours[0]?.id ?? null });
    expect(toListingDetail(toured, context)?.tour).toEqual({
      sceneCount: samples.tours[0]?.scenes.length,
    });
    expect(toListingDetail(toured, { ...context, tourSceneCounts: new Map() })?.tour).toBeNull();
  });

  it('refuses a private field in the public shape', () => {
    const detail = toListingDetail(house(), context);
    expect(listingDetailSchema.safeParse(detail).success).toBe(true);
    expect(listingDetailSchema.safeParse({ ...detail, owner: house().owner }).success).toBe(false);
  });
});

describe('price and featured requests', () => {
  const price = { currency: 'USD', official: 100_00, ours: 90_00, terms: { kind: 'cash' } };
  const until = '2027-01-01T00:00:00Z';

  it('set prices with the version read, by the price rules', () => {
    expect(setListingPricesRequestSchema.safeParse({ version: 2, price }).success).toBe(true);
    const above = { ...price, ours: 110_00 };
    const issue = setListingPricesRequestSchema.safeParse({ version: 2, price: above }).error
      ?.issues[0];
    expect(issue?.path).toEqual(['price', 'ours']);
    expect(setListingPricesRequestSchema.safeParse({ price }).success).toBe(false);
  });

  it('feature a house at a rank from 1 to 100', () => {
    const request = (rank: number) => ({ version: 1, featured: { until, rank } });
    expect(featureListingRequestSchema.safeParse(request(1)).success).toBe(true);
    expect(featureListingRequestSchema.safeParse(request(0)).success).toBe(false);
    expect(featureListingRequestSchema.safeParse(request(101)).success).toBe(false);
    expect(featureListingRequestSchema.safeParse({ version: 1, featured: null }).success).toBe(
      false,
    );
  });

  it('unfeature with the version only', () => {
    expect(unfeatureListingRequestSchema.safeParse({ version: 1 }).success).toBe(true);
    expect(unfeatureListingRequestSchema.safeParse({ version: 1, featured: null }).success).toBe(
      false,
    );
  });
});
