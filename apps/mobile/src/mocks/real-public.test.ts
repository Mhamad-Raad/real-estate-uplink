import type { PublicApi } from '@uplink/api-client';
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

describe('withRealPublic', () => {
  it('reads what the API serves from it, and sends forms to the samples', async () => {
    const { api, http, cityId } = await setUp();
    expect(api.public).toMatchObject(http);
    // A house the stand-in for the API does not even have.
    const { items } = await createSampleApi().public.searchListings({ cityId }, { limit: 2 });
    const lead = { channel: 'call', listingCode: items[1]?.code ?? '', locale: 'en' } as const;
    const options = { idempotencyKey: '00000000-0000-4000-8000-000000000001' };
    await expect(api.public.createLead(lead, options)).resolves.toEqual({ received: true });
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

  it('shows no section when the API has no houses, and fails when the API does', async () => {
    const { api, http, cityId } = await setUp();
    http.searchListings.mockResolvedValue({ items: [], nextCursor: null });
    expect(await api.public.getHome(cityId)).toEqual({ cityId, sections: [] });
    http.searchListings.mockRejectedValue(new Error('down'));
    await expect(api.public.getHome(cityId)).rejects.toThrow('down');
  });
});
