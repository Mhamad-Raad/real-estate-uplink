import { type PublicApi, UplinkApiError, type UplinkApi } from '@uplink/api-client';
import type { HttpPublicMethods } from '@uplink/api-client/http';
import type { Home, HomeSectionType, ListingSort } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';

/** The Home sections that are only an order of the houses, which the API's search can give. */
const SEARCHED: Partial<Record<HomeSectionType, ListingSort>> = { hot: 'hot', latest: 'newest' };

/** How many houses each of them shows. */
const SECTION_HOUSES = 10;

/** Their titles and layouts, for every city: the API may have cities the samples do not. */
const searchedSections = () =>
  [...createSamples().homeSections]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap(({ id, type, layout, title }) => {
      const sort = SEARCHED[type];
      return sort === undefined ? [] : [{ section: { id, type, layout, title }, sort }];
    });

/**
 * Home has no route yet. Its sample houses would hide the real ones and open pages the API does not
 * know, so the sample's titles and layouts are filled with the API's houses. Sections only staff can
 * fill (hand-picked, featured, a saved search) are left out.
 */
const homeWith = (http: Pick<PublicApi, 'searchListings'>): PublicApi['getHome'] => {
  const searched = searchedSections();
  return async (cityId, options): Promise<Home> => {
    const sections = await Promise.all(
      searched.map(async ({ section, sort }) => {
        const page = { limit: SECTION_HOUSES };
        const { items } = await http.searchListings({ cityId, sort }, page, options);
        return { ...section, items: [...items] };
      }),
    );
    return { cityId, sections: sections.filter(({ items }) => items.length > 0) };
  };
};

/**
 * The API cannot take these yet. The samples would say "sent" for a request that reaches nobody, so
 * the form says that it failed instead; Call and WhatsApp stay beside it.
 */
const notSent = () =>
  Promise.reject(new UplinkApiError('INTERNAL', 'The API has no route for this yet.'));

/**
 * The app on a real API: areas, search, the map, houses, their tours and the app config come from
 * it. Named one by one: a new method must be put on one side or the other, or this does not compile.
 */
export const withRealPublic = (
  sample: UplinkApi,
  http: Pick<PublicApi, HttpPublicMethods>,
): UplinkApi => ({
  ...sample,
  public: {
    getAppConfig: http.getAppConfig,
    listAreas: http.listAreas,
    searchListings: http.searchListings,
    listMapPins: http.listMapPins,
    getListing: http.getListing,
    getTour: http.getTour,
    listSimilar: http.listSimilar,
    getHome: homeWith(http),
    createLead: notSent,
    createSubmission: notSent,
  },
});
