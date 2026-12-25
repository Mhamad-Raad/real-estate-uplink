import { describe, expect, it } from 'vitest';
import {
  activityEntrySchema,
  appConfigSchema,
  cityIdOf,
  listingCardSchema,
  listingDetailSchema,
  mapPinSchema,
  publishProblems,
  staffAreaSchema,
  staffHomeSectionSchema,
  staffLeadSchema,
  staffListingSchema,
  staffMemberSchema,
  staffSettingsSchema,
  staffSubmissionSchema,
  staffTourSchema,
  toListingCard,
  toListingDetail,
  toMapPin,
} from '../src/index.ts';
import {
  createListingFactory,
  createSamples,
  sampleAreaId,
  samplePhotoFile,
  SAMPLE_EPOCH,
} from '../src/samples/index.ts';

const samples = createSamples();
const context = {
  areas: new Map(samples.areas.map((area) => [area.id, area])),
  now: SAMPLE_EPOCH,
  tourSceneCounts: new Map(samples.tours.map((tour) => [tour.id, tour.scenes.length])),
};

const PRIVATE_KEYS = [
  'owner',
  'internalNotes',
  'ownerAgreementMediaId',
  'priceUsdCents',
  'createdBy',
  'updatedBy',
  'version',
  'featured',
  'tourId',
];

const keysOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]);
};

describe('samples', () => {
  it('has 20 listings across both cities, all marked as samples', () => {
    expect(samples.listings).toHaveLength(20);
    const cities = new Set(samples.listings.map(({ areaId }) => cityIdOf(areaId, context.areas)));
    expect(cities).toEqual(new Set([sampleAreaId('slemani'), sampleAreaId('erbil')]));
    expect(samples.listings.every(({ isSample }) => isSample)).toBe(true);
  });

  it('mixes types, deals, payments, tours and featured houses', () => {
    const kinds = new Set(samples.listings.map(({ price }) => price.terms.kind));
    const types = new Set(samples.listings.map(({ propertyType }) => propertyType));
    expect([...kinds].sort()).toEqual(['cash', 'installments', 'rent']);
    expect([...types].sort()).toEqual(['apartment', 'farm', 'house']);
    expect(samples.tours.length).toBeGreaterThanOrEqual(8);
    expect(
      samples.listings.filter(({ featured }) => featured !== null).length,
    ).toBeGreaterThanOrEqual(4);
    expect(new Set(samples.listings.map(({ price }) => price.currency)).size).toBe(2);
  });

  it.each([
    ['areas', samples.areas, staffAreaSchema],
    ['listings', samples.listings, staffListingSchema],
    ['tours', samples.tours, staffTourSchema],
    ['home sections', samples.homeSections, staffHomeSectionSchema],
    ['team', samples.team, staffMemberSchema],
    ['leads', samples.leads, staffLeadSchema],
    ['submissions', samples.submissions, staffSubmissionSchema],
    ['activity', samples.activity, activityEntrySchema],
  ] as const)('parses every sample in %s', (_, items, schema) => {
    for (const item of items) expect(schema.parse(item)).toEqual(item);
  });

  it('parses the settings and the app config', () => {
    expect(staffSettingsSchema.parse(samples.settings)).toEqual(samples.settings);
    expect(appConfigSchema.parse(samples.appConfig)).toEqual(samples.appConfig);
  });

  it('is ready to publish wherever it is published', () => {
    for (const listing of samples.listings.filter(({ publishedAt }) => publishedAt !== null)) {
      expect(publishProblems(listing)).toEqual([]);
    }
  });

  it('uses only sample photos that exist in the repo', () => {
    const urls = samples.listings.flatMap(({ photos }) =>
      photos.flatMap(({ variants }) => variants),
    );
    expect(urls.every(({ url }) => samplePhotoFile(url) !== undefined)).toBe(true);
  });

  it('builds the same data every time', () => {
    expect(createSamples()).toEqual(samples);
  });

  it('uses only phone numbers in the made-up range', () => {
    const phones = JSON.stringify(samples).match(/\+964\d+/g) ?? [];
    expect(phones.length).toBeGreaterThan(0);
    expect(phones.every((phone) => phone.startsWith('+9647500000'))).toBe(true);
  });
});

describe('public samples', () => {
  const visible = samples.listings.filter(
    (listing) => toListingCard(listing, context) !== undefined,
  );

  it('shows the houses customers may see', () => {
    expect(visible.length).toBe(18);
  });

  it.each(visible.map((listing) => [listing.code, listing] as const))(
    '%s has no private field',
    (_, listing) => {
      const card = listingCardSchema.parse(toListingCard(listing, context));
      const detail = listingDetailSchema.parse(toListingDetail(listing, context));
      const pin = mapPinSchema.parse(toMapPin(listing, context));
      for (const view of [card, detail, pin]) {
        expect(keysOf(view).filter((key) => PRIVATE_KEYS.includes(key))).toEqual([]);
        const text = JSON.stringify(view);
        if (listing.owner === undefined) throw new Error('Every sample house has its owner.');
        expect(text).not.toContain(listing.owner.phone);
        expect(text).not.toContain(listing.owner.name);
        if (listing.internalNotes) expect(text).not.toContain(listing.internalNotes);
        if (listing.locationPrecision === 'approximate') {
          expect(text).not.toContain(String(listing.location.lat));
          expect(text).not.toContain(String(listing.location.lng));
        }
      }
    },
  );
});

describe('createListingFactory', () => {
  it('builds valid listings, the same for the same seed', () => {
    const [first, second] = [
      createListingFactory(3, SAMPLE_EPOCH),
      createListingFactory(3, SAMPLE_EPOCH),
    ];
    const built = Array.from({ length: 50 }, () => first());
    for (const listing of built)
      expect(staffListingSchema.safeParse(listing).error).toBeUndefined();
    expect(second()).toEqual(built[0]);
  });
});
