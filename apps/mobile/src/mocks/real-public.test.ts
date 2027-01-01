import type { PublicApi } from '@uplink/api-client';
import type { CreateSubmissionRequest } from '@uplink/contracts';
import { createSampleApi } from '@uplink/api-client/sample';
import { withRealPublic } from './real-public';

const notCalled = () => Promise.reject(new Error('Not part of this test.'));

/** Stands in for the API: it has only the first of the sample's houses. */
const setUp = async () => {
  const sample = createSampleApi();
  const [city] = (await sample.public.getAppConfig()).cities;
  if (!city) throw new Error('The samples have cities.');
  const { items } = await sample.public.searchListings({ cityId: city.id }, { limit: 1 });
  const searchListings = jest.fn<
    ReturnType<PublicApi['searchListings']>,
    Parameters<PublicApi['searchListings']>
  >(() => Promise.resolve({ items, nextCursor: null }));
  const http = {
    getAppConfig: jest.fn(notCalled),
    listAreas: jest.fn(notCalled),
    listMapPins: jest.fn(notCalled),
    getListing: jest.fn(notCalled),
    getTour: jest.fn(notCalled),
    listSimilar: jest.fn(notCalled),
    searchListings,
  };
  return { api: withRealPublic(sample, http), http, cityId: city.id, items };
};

const submissionIn = (areaId: string): CreateSubmissionRequest => ({
  deal: 'sale',
  propertyType: 'house',
  areaId,
  askingPrice: { amount: 10_000_000, currency: 'USD' },
  ownerName: 'Sara',
  ownerPhone: '+9647500000199',
  locale: 'en',
  consent: true,
});

describe('withRealPublic', () => {
  it('reads what the API serves from it', async () => {
    const { api, http } = await setUp();
    expect(api.public).toMatchObject(http);
  });

  // UPL-0999 is a house the samples do not have, as every house staff add.
  it.each(['UPL-0001', 'UPL-0999'])('never says that a request for %s was sent', async (code) => {
    const { api, cityId } = await setUp();
    const lead = { channel: 'call', listingCode: code, locale: 'en' } as const;
    const options = { idempotencyKey: '00000000-0000-4000-8000-000000000001' };
    const failed = { name: 'UplinkApiError', code: 'INTERNAL' };
    await expect(api.public.createLead(lead, options)).rejects.toMatchObject(failed);
    const submission = submissionIn(cityId);
    await expect(api.public.createSubmission(submission, options)).rejects.toMatchObject(failed);
  });

  it("fills Home with the API's houses, and leaves out sections only staff can fill", async () => {
    const { api, http, cityId, items } = await setUp();
    const home = await api.public.getHome(cityId);
    expect(home.sections.map(({ type }) => type).sort()).toEqual(['hot', 'latest']);
    for (const section of home.sections) expect(section.items).toEqual(items);
    const asked = http.searchListings.mock.calls.map(([filters]) => filters);
    expect(asked).toHaveLength(2);
    expect(asked).toContainEqual({ cityId, sort: 'hot' });
    expect(asked).toContainEqual({ cityId, sort: 'newest' });
  });

  it('fills Home for a city the samples do not know', async () => {
    const { api, http } = await setUp();
    const cityId = '00000000-0000-4000-8000-0000000000aa';
    const home = await api.public.getHome(cityId);
    expect(home.cityId).toBe(cityId);
    expect(home.sections.map(({ type }) => type).sort()).toEqual(['hot', 'latest']);
    expect(http.searchListings.mock.calls.every(([filters]) => filters.cityId === cityId)).toBe(
      true,
    );
  });

  it('shows no section when the API has no houses, and fails when the API does', async () => {
    const { api, http, cityId } = await setUp();
    http.searchListings.mockResolvedValue({ items: [], nextCursor: null });
    expect(await api.public.getHome(cityId)).toEqual({ cityId, sections: [] });
    http.searchListings.mockRejectedValue(new Error('down'));
    await expect(api.public.getHome(cityId)).rejects.toThrow('down');
  });
});
