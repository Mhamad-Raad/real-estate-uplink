import {
  assignPhotographerRequestSchema,
  changeListingStatusRequestSchema,
  createListingRequestSchema,
  featureListingRequestSchema,
  pageQuerySchema,
  reorderListingPhotosRequestSchema,
  saveListingRequestSchema,
  setListingPricesRequestSchema,
  staffListingRequestOf,
  staffListingSearchParamsSchema,
  unfeatureListingRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../../src/port.ts';
import { parsed, type Route } from './sample-server.ts';

export const HOUSE_ROUTE = /^\/v1\/staff\/listings\/([^/]+)(\/[a-z/]+)?$/;
const idIn = (url: URL) => decodeURIComponent(HOUSE_ROUTE.exec(url.pathname)?.[1] ?? '');
const paramsOf = (url: URL) => Object.fromEntries(url.searchParams);
const HOUSE = '/v1/staff/listings/:id';

/** The staff house routes of the stand-in API, each body checked with the API's own schema. */
export const staffHouseRoutes = (staff: StaffApi): Record<string, Route> => ({
  'GET /v1/staff/listings': (_, url) => {
    const { query, page } = staffListingRequestOf(
      parsed(staffListingSearchParamsSchema, paramsOf(url)),
    );
    return staff.listListings(query, page);
  },
  'POST /v1/staff/listings': (body, _, headers) =>
    staff.createListing(parsed(createListingRequestSchema, body).listing, {
      idempotencyKey: headers.get('Idempotency-Key') ?? '',
    }),
  [`GET ${HOUSE}`]: (_, url) => staff.getListing(idIn(url)),
  [`PUT ${HOUSE}`]: (body, url) =>
    staff.saveListing(idIn(url), parsed(saveListingRequestSchema, body)),
  [`GET ${HOUSE}/prices`]: (_, url) =>
    staff.listListingPrices(idIn(url), parsed(pageQuerySchema, paramsOf(url))),
  [`GET ${HOUSE}/history`]: (_, url) =>
    staff.listListingHistory(idIn(url), parsed(pageQuerySchema, paramsOf(url))),
  [`PUT ${HOUSE}/prices`]: (body, url) =>
    staff.setListingPrices(idIn(url), parsed(setListingPricesRequestSchema, body)),
  [`POST ${HOUSE}/status`]: (body, url) =>
    staff.changeListingStatus(idIn(url), parsed(changeListingStatusRequestSchema, body)),
  [`POST ${HOUSE}/feature`]: (body, url) =>
    staff.featureListing(idIn(url), parsed(featureListingRequestSchema, body)),
  [`POST ${HOUSE}/unfeature`]: (body, url) =>
    staff.unfeatureListing(idIn(url), parsed(unfeatureListingRequestSchema, body)),
  [`GET ${HOUSE}/photographers`]: (_, url) => staff.listHousePhotographers(idIn(url)),
  [`PUT ${HOUSE}/photographer`]: (body, url) =>
    staff.assignPhotographer(idIn(url), parsed(assignPhotographerRequestSchema, body)),
  [`PUT ${HOUSE}/media/order`]: (body, url) =>
    staff.reorderListingPhotos(idIn(url), parsed(reorderListingPhotosRequestSchema, body)),
});
