import { listingFiltersSchema } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import {
  activeFilters,
  clearFilters,
  committed,
  EMPTY_FILTERS,
  removeActive,
  setDeal,
  setFilter,
  setPayment,
  setRentPeriod,
  toggleIn,
  toQuery,
  withoutConflicts,
  type SearchFilters,
} from './filters';
import { sampleApiForTests } from './tests/render';

const slemani = sampleAreaId('slemani');
const price = { min: 100_000_00 };

describe('filter rules', () => {
  it('drops a payment plan and its limits when the deal turns to rent', () => {
    const installments = setFilter(
      setPayment(EMPTY_FILTERS, 'installments'),
      'monthlyMaxUsdCents',
      50_000,
    );
    expect(installments).toMatchObject({ deal: 'sale', payment: 'installments' });
    const rent = setDeal(installments, 'rent');
    expect(rent.deal).toBe('rent');
    expect(rent.payment).toBeUndefined();
    expect(rent.monthlyMaxUsdCents).toBeUndefined();
  });

  it('keeps only filters the API accepts together', () => {
    const mixed: SearchFilters = {
      sort: 'newest',
      deal: 'rent',
      payment: 'cash',
      rentPeriod: 'monthly',
      downPaymentMaxUsdCents: 1,
    };
    const cleaned = withoutConflicts(mixed);
    expect(listingFiltersSchema.safeParse({ ...cleaned, cityId: slemani }).success).toBe(true);
    expect(cleaned).toMatchObject({ deal: 'rent', rentPeriod: 'monthly' });
  });

  it('keeps the price while its track stays, and forgets it when the track changes', () => {
    const sale = setFilter(setDeal(EMPTY_FILTERS, 'sale'), 'priceUsdCents', price);
    expect(setDeal(sale, 'sale').priceUsdCents).toEqual(price);
    expect(setPayment(sale, 'cash').priceUsdCents).toEqual(price);
    expect(setPayment(sale, 'installments').priceUsdCents).toEqual(price);
    expect(setDeal(sale, 'rent').priceUsdCents).toBeUndefined();
    expect(setDeal(sale, undefined).priceUsdCents).toBeUndefined();
    const monthly = setFilter(
      setRentPeriod(setDeal(EMPTY_FILTERS, 'rent'), 'monthly'),
      'priceUsdCents',
      price,
    );
    expect(monthly.priceUsdCents).toEqual(price);
    expect(setRentPeriod(monthly, 'yearly').priceUsdCents).toBeUndefined();
    // Rent of any period would compare monthly and yearly amounts on one track.
    expect(setRentPeriod(monthly, undefined).priceUsdCents).toBeUndefined();
  });

  it('treats an emptied list as no filter', () => {
    expect(toggleIn(undefined, 'house')).toEqual(['house']);
    expect(toggleIn(['house'], 'farm')).toEqual(['house', 'farm']);
    expect(toggleIn(['house'], 'house')).toBeUndefined();
  });

  it('lists every active filter and removes each on its own', () => {
    const filters: SearchFilters = {
      sort: 'price_asc',
      q: 'villa',
      deal: 'sale',
      payment: 'installments',
      downPaymentMaxUsdCents: 1,
      monthlyMaxUsdCents: 1,
      propertyTypes: ['house', 'farm'],
      areaIds: ['a'],
      bbox: { west: 45.4, south: 35.5, east: 45.5, north: 35.6 },
      priceUsdCents: price,
      bedroomsMin: 2,
      bathroomsMin: 1,
      sizeM2: { max: 300 },
      furnished: false,
      features: ['garden'],
      hasTour: true,
    };
    const active = activeFilters(filters);
    expect(active).toHaveLength(16);
    const cleared = active.reduce(removeActive, filters);
    expect(activeFilters(cleared)).toEqual([]);
    expect(cleared.sort).toBe('price_asc');
  });

  it('removes one of several types and keeps the rest', () => {
    const filters: SearchFilters = { sort: 'newest', propertyTypes: ['house', 'farm'] };
    expect(removeActive(filters, { kind: 'type', type: 'house' }).propertyTypes).toEqual(['farm']);
  });

  it('commits tidy text, and none when only spaces or refused characters were typed', () => {
    expect(committed({ sort: 'newest', q: '  white   villa ' }).q).toBe('white villa');
    const blank = committed({ sort: 'newest', q: ' \u202e  ' });
    expect(blank.q).toBeUndefined();
    expect(activeFilters(blank)).toEqual([]);
  });

  it('clears everything but the sort', () => {
    expect(clearFilters({ sort: 'hot', deal: 'rent', q: 'x' })).toEqual({ sort: 'hot' });
  });
});

describe('toQuery', () => {
  it('adds the city and tidies the text, leaving blank text out', () => {
    expect(toQuery(slemani, { sort: 'newest', q: '  white   villa ' })).toMatchObject({
      cityId: slemani,
      q: 'white villa',
    });
    expect(toQuery(slemani, { sort: 'newest', q: '   ' }).q).toBeUndefined();
  });

  it('takes out pasted characters the API would refuse, so the search still runs', () => {
    const query = toQuery(slemani, { sort: 'newest', q: 'villa\u202e\u0007 sarchnar\n' });
    expect(query.q).toBe('villa sarchnar');
    expect(listingFiltersSchema.safeParse(query).success).toBe(true);
  });

  it('finds a house typed with Arabic letters for its Kurdish area, through the API', async () => {
    const api = sampleApiForTests();
    const page = (q: string) =>
      api.public.searchListings(toQuery(slemani, { sort: 'newest', q }), { limit: 50 });
    const kurdish = await page('بەختیاری');
    // The same name with Arabic ي and ه, as an Arabic keyboard types it.
    const arabicKeyboard = await page('بهختياري');
    expect(kurdish.items.length).toBeGreaterThan(0);
    expect(arabicKeyboard.items.map(({ id }) => id)).toEqual(kurdish.items.map(({ id }) => id));
  });
});
