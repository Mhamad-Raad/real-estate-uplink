import { listingFiltersSchema, type ListingFiltersInput } from '@uplink/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryPublicHouses } from '../../../../tests/support/in-memory-public-houses.ts';
import { NOW } from '../../../../tests/support/listing-fixtures.ts';
import { publicHouse } from '../../../../tests/support/public-house-fixtures.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import {
  createGetPublicListing,
  createListMapPins,
  createListSimilarListings,
  createSearchPublicListings,
  MAX_MAP_PINS,
  MAX_SIMILAR_HOUSES,
} from './read-public-listings.ts';

const cityId = '00000000-0000-7000-8000-0000000000a2';
const search = (filters: Omit<ListingFiltersInput, 'cityId'> = {}) =>
  listingFiltersSchema.parse({ cityId, ...filters });
const FIRST = { after: null, limit: 20 };
const HOUR = 3_600_000;

let store: InMemoryPublicHouses;
let deps: ReturnType<InMemoryPublicHouses['dependencies']>;
beforeEach(() => {
  store = new InMemoryPublicHouses();
  deps = store.dependencies(() => NOW);
});

describe('searching public houses', () => {
  it('turns the typed text into normalised words, each once', async () => {
    await createSearchPublicListings(deps)(search({ q: ' علي  على HOUSE house ' }), FIRST);
    expect(store.asked[0]?.filter.words).toEqual(['علی', 'house']);
  });

  it('reads the exchange rate only for a search that compares payments', async () => {
    const list = createSearchPublicListings(deps);
    await list(search({ deal: 'sale', payment: 'installments' }), FIRST);
    expect([store.rateReads, store.asked[0]?.filter.installments]).toEqual([0, null]);
    const limited = { deal: 'sale', payment: 'installments', monthlyMaxUsdCents: 90_000 } as const;
    await list(search(limited), FIRST);
    expect(store.rateReads).toBe(1);
    expect(store.asked[1]?.filter.installments).toMatchObject({
      monthlyMaxUsdCents: 90_000,
      usdToIqd: 1500,
    });
  });

  it('marks a house as featured until its time is over', async () => {
    store.houses.push(
      publicHouse(1, { featuredUntil: new Date(NOW.getTime() + HOUR) }),
      publicHouse(2, { featuredUntil: new Date(NOW.getTime() - HOUR) }),
      publicHouse(3),
    );
    const { items } = await createSearchPublicListings(deps)(search(), FIRST);
    expect(items.map(({ isFeatured }) => isFeatured)).toEqual([true, false, false]);
  });

  it('asks for no more pins than one answer holds', async () => {
    await createListMapPins(deps)(search());
    expect(store.asked[0]?.limit).toBe(MAX_MAP_PINS);
  });
});

describe('reading one public house', () => {
  it('refuses a code nobody can see, for the page and for similar houses', async () => {
    await expect(createGetPublicListing(deps)('UPL-0009')).rejects.toThrow(NotFoundError);
    await expect(createListSimilarListings(deps)('UPL-0009')).rejects.toThrow(NotFoundError);
  });

  it('suggests at most six others, never the house itself', async () => {
    store.houses.push(...Array.from({ length: 9 }, (_, n) => publicHouse(n + 1)));
    const similar = await createListSimilarListings(deps)('UPL-0001');
    expect(similar).toHaveLength(MAX_SIMILAR_HOUSES);
    expect(similar.map(({ code }) => code)).not.toContain('UPL-0001');
  });
});
