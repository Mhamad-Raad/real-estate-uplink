import { createHttpApi } from '@uplink/api-client/http';
import { createSampleApi } from '@uplink/api-client/sample';
import { describePublicListingsContract, type PublicListingsApi } from '@uplink/api-client/testing';
import type { ListingFiltersInput } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { afterAll, describe, expect, it } from 'vitest';
import { browserFetch } from '../support/browser-fetch.ts';
import { TEST_ADDRESSES } from '../support/in-memory-app.ts';
import { seededDatabase } from '../support/seeded-database.ts';

// The mobile app was built on the sample adapter. Here the HTTP adapter and the API answer from the
// same houses in Postgres: first the shared contract, then the very same answers, search by search.

const { close, app, samples } = await seededDatabase('public_listings_samples');
afterAll(close);

const slemani = sampleAreaId('slemani');
const erbil = sampleAreaId('erbil');
const origin = TEST_ADDRESSES.DASHBOARD_ORIGIN;
const http: PublicListingsApi = createHttpApi({
  baseUrl: origin,
  fetch: browserFetch(app, { origin }),
}).public;
const sample: PublicListingsApi = createSampleApi({ now: () => SAMPLE_EPOCH }).public;
const farm = samples.listings.find(({ code }) => code === 'UPL-0005');
if (farm === undefined) throw new Error('The samples have no UPL-0005');

describePublicListingsContract('http on the API', () =>
  Promise.resolve({
    api: http,
    cityId: slemani,
    otherCityId: erbil,
    shownCode: 'UPL-0001',
    hidden: { code: farm.code, exact: farm.location },
    draftCode: 'UPL-0010',
  }),
);

const SEARCHES: readonly Omit<ListingFiltersInput, 'cityId'>[] = [
  {},
  { sort: 'price_asc' },
  { sort: 'price_desc' },
  { sort: 'hot' },
  { deal: 'sale' },
  { deal: 'rent' },
  { deal: 'rent', rentPeriod: 'monthly' },
  { deal: 'rent', rentPeriod: 'yearly' },
  { deal: 'sale', payment: 'cash' },
  { deal: 'sale', payment: 'installments' },
  { deal: 'sale', payment: 'installments', downPaymentMaxUsdCents: 5_000_000 },
  { deal: 'sale', payment: 'installments', monthlyMaxUsdCents: 150_000 },
  { propertyTypes: ['apartment'] },
  { propertyTypes: ['house', 'farm'], sort: 'price_desc' },
  { priceUsdCents: { min: 10_000_000 } },
  { priceUsdCents: { max: 20_000_000 }, sort: 'price_asc' },
  { bedroomsMin: 0 },
  { bedroomsMin: 4 },
  { bathroomsMin: 2 },
  { sizeM2: { min: 150, max: 400 } },
  { furnished: true },
  { furnished: false },
  { features: ['parking'] },
  { features: ['parking', 'garden'] },
  { hasTour: true },
  { areaIds: [sampleAreaId('sarchnar'), sampleAreaId('ankawa')] },
  { q: 'اشتي' },
  { q: 'ئاشتی' },
  { q: 'UPL-0004' },
  { q: 'upl 0004' },
  { q: 'slemani' },
  { q: 'house garden' },
  { q: '٠٠٠٤' },
  { q: '100%_\\' },
  { q: '!!!' },
  { q: 'nothing is called this' },
  { bbox: { west: 45.3, south: 35.5, east: 45.42, north: 35.6 } },
  { bbox: { west: -180, south: -90, east: 180, north: 90 } },
];

describe.each([
  ['Slemani', slemani],
  ['Erbil', erbil],
])('the API and the samples in %s', (_, cityId) => {
  it.each(SEARCHES.map((filters) => [JSON.stringify(filters), filters] as const))(
    'answer the same cards and pins for %s',
    async (_name, search) => {
      const filters: ListingFiltersInput = { cityId, ...search };
      const cards = await http.searchListings(filters, { limit: 50 });
      expect(cards.items).toEqual((await sample.searchListings(filters, { limit: 50 })).items);
      expect(await http.listMapPins(filters)).toEqual(await sample.listMapPins(filters));
    },
  );
});

describe('the API and the samples', () => {
  /** The house page and its similar houses, or the code of the error. */
  const answersOf = async (api: PublicListingsApi, code: string) => {
    const settled = await Promise.allSettled([api.getListing(code), api.listSimilar(code)]);
    return settled.map((result) =>
      result.status === 'fulfilled' ? result.value : (result.reason as { code: string }).code,
    );
  };

  it.each(samples.listings.map(({ code, status }) => [code, status] as const))(
    'answer the same page and similar houses for %s (%s)',
    async (code) => {
      expect(await answersOf(http, code)).toEqual(await answersOf(sample, code));
    },
  );
});
