import type { PublicApi, UplinkApi } from '@uplink/api-client';
import type { HttpPublicMethods } from '@uplink/api-client/http';
import type { Home, HomeSectionType, ListingSort } from '@uplink/contracts';

/** The Home sections that are only an order of the houses, which the API's search can give. */
const SEARCHED: Partial<Record<HomeSectionType, ListingSort>> = { hot: 'hot', latest: 'newest' };

/** How many houses each of them shows. */
const SECTION_HOUSES = 10;

/**
 * Home has no route yet. Its sample houses would hide the real ones and open pages the API
 * does not know, so the sample's titles and layouts are filled with the API's houses. Sections only
 * staff can fill (hand-picked, featured, a saved search) are left out.
 */
const homeWith =
  (sample: PublicApi, http: Pick<PublicApi, 'searchListings'>): PublicApi['getHome'] =>
  async (cityId, options): Promise<Home> => {
    const home = await sample.getHome(cityId, options);
    const sections = await Promise.all(
      home.sections.map(async (section) => {
        const sort = SEARCHED[section.type];
        if (sort === undefined) return { ...section, items: [] };
        const page = { limit: SECTION_HOUSES };
        const { items } = await http.searchListings({ cityId, sort }, page, options);
        return { ...section, items: [...items] };
      }),
    );
    return { cityId, sections: sections.filter(({ items }) => items.length > 0) };
  };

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
    getHome: homeWith(sample.public, http),
    // No route yet: a call-back request or a submitted house reaches nobody.
    createLead: (request, options) => sample.public.createLead(request, options),
    createSubmission: (request, options) => sample.public.createSubmission(request, options),
  },
});
