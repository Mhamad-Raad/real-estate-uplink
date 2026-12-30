import {
  isInBbox,
  type ListingCard,
  listingCardSchema,
  listingDetailSchema,
  type ListingFiltersInput,
  mapPinSchema,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { PublicApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type PublicListingsApi = Pick<
  PublicApi,
  'searchListings' | 'listMapPins' | 'getListing' | 'listSimilar'
>;

export type PublicListingsContractWorld = {
  readonly api: PublicListingsApi;
  /** A city with at least three public houses, for sale and for rent, some with a tour. */
  readonly cityId: string;
  /** Another city with public houses; the two have rents by the month and by the year. */
  readonly otherCityId: string;
  /** A public house in `cityId` whose exact place is shown, with others on the same terms there. */
  readonly shownCode: string;
  /** A public house in `cityId` whose exact place is hidden, and that place. */
  readonly hidden: { readonly code: string; readonly exact: { lat: number; lng: number } };
  /** A house that is saved but was never published. */
  readonly draftCode: string;
};

export type PublicListingsContractSetup = () => Promise<PublicListingsContractWorld>;

const codesOf = (items: readonly { readonly code: string }[]) => items.map(({ code }) => code);

/** Every result, asked for two at a time. */
const allPages = async (api: PublicListingsApi, filters: ListingFiltersInput) => {
  const found: ListingCard[] = [];
  let cursor: string | null = null;
  do {
    const page = await api.searchListings(filters, { limit: 2, ...(cursor && { cursor }) });
    expect(page.items.length).toBeLessThanOrEqual(2);
    found.push(...page.items.map((item) => listingCardSchema.parse(item)));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return found;
};

const pagesOneCity = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, otherCityId } = await setup();
  const whole = await api.searchListings({ cityId }, { limit: 50 });
  expect(whole.items.length).toBeGreaterThan(2);
  expect(whole.items.every(({ area }) => area.cityId === cityId)).toBe(true);
  for (const sort of ['newest', 'price_asc', 'price_desc', 'hot'] as const) {
    const sorted = await api.searchListings({ cityId, sort }, { limit: 50 });
    expect(codesOf(await allPages(api, { cityId, sort }))).toEqual(codesOf(sorted.items));
    expect([...codesOf(sorted.items)].sort()).toEqual([...codesOf(whole.items)].sort());
  }
  const other = await api.searchListings({ cityId: otherCityId }, { limit: 50 });
  expect(other.items.length).toBeGreaterThan(0);
  expect(other.items.every(({ area }) => area.cityId === otherCityId)).toBe(true);
};

const filtersLikeThePins = async (setup: PublicListingsContractSetup) => {
  const { api, cityId } = await setup();
  const searches: ListingFiltersInput[] = [
    { cityId, deal: 'rent' },
    { cityId, deal: 'sale', payment: 'cash' },
    { cityId, hasTour: true },
    { cityId, propertyTypes: ['house', 'farm'], bedroomsMin: 1 },
  ];
  for (const filters of searches) {
    const cards = await allPages(api, filters);
    expect(cards.length).toBeGreaterThan(0);
    const pins = (await api.listMapPins(filters)).map((pin) => mapPinSchema.parse(pin));
    expect(codesOf(pins)).toEqual(codesOf(cards));
  }
  const rentals = await allPages(api, { cityId, deal: 'rent' });
  expect(rentals.every(({ price }) => price.terms.kind === 'rent')).toBe(true);
};

const findsText = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, otherCityId, shownCode } = await setup();
  const byCode = await api.searchListings({ cityId, q: shownCode.toLowerCase() }, {});
  expect(codesOf(byCode.items)).toEqual([shownCode]);
  expect((await api.searchListings({ cityId: otherCityId, q: shownCode }, {})).items).toEqual([]);
};

const showsOnlyPublicHouses = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, shownCode, draftCode } = await setup();
  const detail = listingDetailSchema.parse(await api.getListing(shownCode));
  expect(detail).toMatchObject({ code: shownCode, location: { precision: 'exact' } });
  expect(detail.photos[0]).toEqual(detail.coverPhoto);
  await expectFailure(api.getListing(draftCode), 'NOT_FOUND');
  await expectFailure(api.listSimilar(draftCode), 'NOT_FOUND');
  await expectFailure(api.getListing('UPL-999999'), 'NOT_FOUND');
  await expectFailure(api.getListing('not a code'), 'VALIDATION_FAILED');
  expect(codesOf(await api.listMapPins({ cityId }))).not.toContain(draftCode);
};

const hidesTheExactPlace = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, hidden } = await setup();
  const { code, exact } = hidden;
  const { location, address } = await api.getListing(code);
  expect(location.precision).toBe('approximate');
  expect(location.point).not.toEqual(exact);
  expect(address).toBeUndefined();
  const pin = (await api.listMapPins({ cityId })).find((item) => item.code === code);
  expect(pin).toMatchObject({ precision: 'approximate', point: location.point });
  const boxAround = ({ lat, lng }: { lat: number; lng: number }) => {
    const reach = 1e-7;
    return { west: lng - reach, south: lat - reach, east: lng + reach, north: lat + reach };
  };
  expect(isInBbox(location.point, boxAround(exact))).toBe(false);
  const found = async (bbox: ReturnType<typeof boxAround>) => [
    ...codesOf(await api.listMapPins({ cityId, bbox })),
    ...codesOf((await api.searchListings({ cityId, bbox }, {})).items),
  ];
  expect(await found(boxAround(exact))).not.toContain(code);
  expect(await found(boxAround(location.point))).toContain(code);
};

const comparesRentsOfOnePeriod = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, otherCityId } = await setup();
  const periods = new Set<string>();
  let compared = 0;
  for (const city of [cityId, otherCityId]) {
    for (const { code, price } of await allPages(api, { cityId: city, deal: 'rent' })) {
      if (price.terms.kind !== 'rent') throw new Error(`${code} is not for rent`);
      const { period } = price.terms;
      periods.add(period);
      for (const other of await api.listSimilar(code)) {
        expect(other.price.terms).toMatchObject({ kind: 'rent', period });
        compared += 1;
      }
    }
  }
  expect(periods).toEqual(new Set(['monthly', 'yearly']));
  expect(compared).toBeGreaterThan(0);
};

const suggestsSimilar = async (setup: PublicListingsContractSetup) => {
  const { api, cityId, shownCode } = await setup();
  const { price } = await api.getListing(shownCode);
  const similar = await api.listSimilar(shownCode);
  expect(similar.length).toBeGreaterThan(0);
  expect(similar.length).toBeLessThanOrEqual(6);
  expect(codesOf(similar)).not.toContain(shownCode);
  for (const item of similar) {
    expect(item.area.cityId).toBe(cityId);
    expect(item.price.terms.kind).toBe(price.terms.kind);
  }
};

const refusesBadSearches = async (setup: PublicListingsContractSetup) => {
  const { api, cityId } = await setup();
  const mixed = { cityId, deal: 'rent', payment: 'cash' } as const;
  await expectFailure(api.searchListings(mixed, {}), 'VALIDATION_FAILED');
  await expectFailure(api.listMapPins(mixed), 'VALIDATION_FAILED');
  await expectFailure(api.searchListings({ cityId }, { limit: 51 }), 'VALIDATION_FAILED');
  await expectFailure(api.searchListings({ cityId }, { cursor: 'made-up' }), 'VALIDATION_FAILED');
};

/** What every adapter of the public house calls must do, the same way the API does. */
export const describePublicListingsContract = (
  adapter: string,
  setup: PublicListingsContractSetup,
) => {
  describe(`${adapter}: public listings contract`, () => {
    it('pages through one city in every sort, each house once', () => pagesOneCity(setup));
    it('filters the list and the map pins alike', () => filtersLikeThePins(setup));
    it('finds a house by its code, only in its city', () => findsText(setup));
    it('shows public houses only', () => showsOnlyPublicHouses(setup));
    it('never gives the exact place of a hidden house away', () => hidesTheExactPlace(setup));
    it('suggests other houses in the city on the same terms', () => suggestsSimilar(setup));
    it('compares monthly rents with monthly and yearly with yearly', () =>
      comparesRentsOfOnePeriod(setup));
    it('refuses filters that do not go together and made-up pages', () =>
      refusesBadSearches(setup));
  });
};
