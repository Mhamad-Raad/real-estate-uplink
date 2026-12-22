import type { Facts } from '../listing/facts.ts';
import type { StaffListing } from '../listing/listing-staff.ts';
import type { PropertyType } from '../shared/enums.ts';
import { SAMPLE_CITY_KEYS, SAMPLE_NEIGHBOURHOODS, sampleAreaId, sampleAreas } from './areas.ts';
import { type ListingRow, type SampleTerms, listingFromRow } from './listing-rows.ts';
import { type Random, intBetween, pick, sampleId, seededRandom } from './random.ts';

const factsFor = (random: Random, type: PropertyType): Facts => {
  switch (type) {
    case 'house':
      return {
        bedrooms: intBetween(random, 2, 6),
        bathrooms: intBetween(random, 1, 4),
        sizeM2: intBetween(random, 150, 450),
        landM2: intBetween(random, 150, 500),
        furnished: random() < 0.3,
      };
    case 'apartment':
      return {
        bedrooms: intBetween(random, 1, 4),
        bathrooms: intBetween(random, 1, 3),
        sizeM2: intBetween(random, 70, 220),
        floorNumber: intBetween(random, 0, 20),
        furnished: random() < 0.4,
      };
    case 'farm':
      return {
        sizeM2: intBetween(random, 60, 200),
        landM2: intBetween(random, 2_000, 20_000),
        furnished: false,
      };
  }
};

/** Our price in whole dollars, and terms that always pass the price rules. */
const termsFor = (random: Random): { ours: number; terms: SampleTerms } => {
  const kind = pick(random, ['cash', 'installments', 'rent'] as const);
  switch (kind) {
    case 'cash':
      return { ours: intBetween(random, 50, 500) * 1_000, terms: { kind } };
    case 'installments': {
      const ours = intBetween(random, 60, 300) * 1_000;
      const downPayment = Math.round(ours * 0.3);
      const months = pick(random, [36, 48, 60] as const);
      return {
        ours,
        terms: {
          kind,
          downPayment,
          monthlyPayment: Math.ceil((ours - downPayment) / months),
          months,
        },
      };
    }
    case 'rent':
      return {
        ours: intBetween(random, 4, 30) * 100,
        terms: { kind, period: pick(random, ['monthly', 'yearly'] as const) },
      };
  }
};

/**
 * Builds valid staff listings from a seed, for tests and screens that need many houses. The same
 * seed gives the same listings. Overrides are applied last and are not checked.
 */
export const createListingFactory = (seed: number, now: Date) => {
  const random = seededRandom(seed);
  const areas = new Map(sampleAreas().map((area) => [area.id, area]));
  const context = {
    now,
    usdToIqd: 1_500,
    centroid: (key: string) => areas.get(sampleAreaId(key))?.centroid ?? { lat: 0, lng: 0 },
    staffIds: [sampleId('staff:Karwan')] as const,
  };
  let count = 0;
  return (overrides: Partial<StaffListing> = {}): StaffListing => {
    count += 1;
    const type = pick(random, ['house', 'apartment', 'farm'] as const);
    const city = pick(random, SAMPLE_CITY_KEYS);
    const area = pick(random, SAMPLE_NEIGHBOURHOODS[city]);
    const { ours, terms } = termsFor(random);
    const number = 1000 + count;
    const row: ListingRow = {
      number,
      area,
      type,
      currency: 'USD',
      official: ours + intBetween(random, 0, 10) * (terms.kind === 'rent' ? 10 : 1_000),
      ours,
      terms,
      facts: factsFor(random, type),
      features: [],
      title: { ckb: `خانووی نموونە ${String(number)}`, en: `Sample house ${String(number)}` },
      description: { ckb: 'تەنها بۆ تاقیکردنەوە.', en: 'For tests only.' },
      hotScore: intBetween(random, 0, 100),
      daysAgo: intBetween(random, 0, 30),
    };
    return { ...listingFromRow(row, context), ...overrides };
  };
};
