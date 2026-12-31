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
  tourGraphProblems,
  toListingCard,
  toListingDetail,
  toMapPin,
} from '../src/index.ts';
import {
  createListingFactory,
  createSamples,
  sampleAreaId,
  samplePhotoFile,
  sampleTourFile,
  SAMPLE_EPOCH,
  SAMPLE_MEDIA_ORIGIN,
  SAMPLE_TOUR_FILES,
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

  it('has only tours that can be walked', () => {
    for (const tour of samples.tours) expect(tourGraphProblems(tour)).toEqual([]);
  });

  it('is ready to publish wherever it is published', () => {
    for (const listing of samples.listings.filter(({ publishedAt }) => publishedAt !== null)) {
      expect(publishProblems(listing)).toEqual([]);
    }
  });

  it('opens every sample room with a door in full view on a narrow phone', () => {
    // The viewer shows 90 degrees from top to bottom; this is what fits across 390 x 844 points,
    // less half a door marker (96 points) so that its ring and name are not cut off.
    const across = (points: number) => Math.atan(points / (844 / 2));
    const reach = across(390 / 2 - 96 / 2);
    for (const { initialView, links } of samples.tours.flatMap(({ scenes }) => scenes)) {
      const distances = links.map(({ yaw }) => Math.abs(yaw - initialView.yaw));
      expect(Math.min(...distances)).toBeLessThan(reach);
    }
  });

  it('uses only sample photos that exist in the repo', () => {
    const urls = samples.listings.flatMap(({ photos }) =>
      photos.flatMap(({ variants }) => variants),
    );
    expect(urls.every(({ url }) => samplePhotoFile(url) !== undefined)).toBe(true);
  });

  it('uses only sample tour files that ship with the app', () => {
    const files = samples.tours.flatMap(({ scenes }) =>
      scenes.flatMap(({ tiles }) => {
        const [level] = tiles.levels;
        const tileUrls: string[] = [];
        for (let col = 0; col < (level?.cols ?? 0); col++) {
          for (let row = 0; row < (level?.rows ?? 0); row++) {
            tileUrls.push(`${tiles.tilesUrl}/0/${String(col)}_${String(row)}.jpg`);
          }
        }
        return [tiles.baseUrl, ...tileUrls];
      }),
    );
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((url) => sampleTourFile(url) === undefined)).toEqual([]);
    expect(new Set(files.map(sampleTourFile))).toEqual(new Set(SAMPLE_TOUR_FILES));
  });

  it('finds no sample tour file outside the sample rooms', () => {
    const tours = `${SAMPLE_MEDIA_ORIGIN}/tours`;
    for (const url of [
      'https://media.example.com/tours/UPL-0001/hall/base.jpg',
      `${tours}/UPL-0001/attic/base.jpg`,
      `${tours}/UPL-0001/hall/tiles/0/9_9.jpg`,
      `${tours}/UPL-0001/hall/../kitchen/base.jpg`,
      `${tours}/../photos/house-1.jpg`,
      `${tours}/UPL-0001/hall/base.jpg?x=1`,
    ]) {
      expect(sampleTourFile(url), url).toBeUndefined();
    }
    expect(sampleTourFile(`${tours}/UPL-0001/hall/tiles/0/3_1.jpg`)).toBe('hall/tiles/0/3_1.jpg');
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
