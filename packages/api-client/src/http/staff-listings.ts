import {
  housePhotographersSchema,
  listingHistoryPageSchema,
  photoOrderSchema,
  priceHistoryPageSchema,
  pageQueryOf,
  pageSchema,
  staffListingSchema,
  staffListingSearchParams,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import { type HttpClient, route } from './http-client.ts';

/** The staff house routes. Uploads follow with the photo upload. */
export type HttpListingMethods =
  | 'listListings'
  | 'getListing'
  | 'createListing'
  | 'saveListing'
  | 'changeListingStatus'
  | 'setListingPrices'
  | 'featureListing'
  | 'unfeatureListing'
  | 'listListingPrices'
  | 'listListingHistory'
  | 'reorderListingPhotos'
  | 'assignPhotographer'
  | 'listHousePhotographers';

const housePageSchema = pageSchema(staffListingSchema);
const LISTINGS = '/v1/staff/listings';
const houseAt = (id: string, rest = '') => `${LISTINGS}/${encodeURIComponent(id)}${rest}`;

const reads = (
  client: HttpClient,
): Pick<
  StaffApi,
  | 'listListings'
  | 'getListing'
  | 'listListingPrices'
  | 'listListingHistory'
  | 'listHousePhotographers'
> => ({
  listListings: (query, page, options) =>
    client.call({
      method: 'GET',
      path: LISTINGS,
      query: staffListingSearchParams(query, page),
      answer: housePageSchema,
      signal: options?.signal,
    }),
  getListing: (id, options) =>
    route(client, 'GET', staffListingSchema)(houseAt(id), undefined, options),
  listListingPrices: (id, page, options) =>
    client.call({
      method: 'GET',
      path: houseAt(id, '/prices'),
      query: pageQueryOf(page),
      answer: priceHistoryPageSchema,
      signal: options?.signal,
    }),
  listListingHistory: (id, page, options) =>
    client.call({
      method: 'GET',
      path: houseAt(id, '/history'),
      query: pageQueryOf(page),
      answer: listingHistoryPageSchema,
      signal: options?.signal,
    }),
  listHousePhotographers: (id, options) =>
    route(client, 'GET', housePhotographersSchema)(
      houseAt(id, '/photographers'),
      undefined,
      options,
    ),
});

export const httpListingsApi = (client: HttpClient): Pick<StaffApi, HttpListingMethods> => {
  const saved = (method: 'POST' | 'PUT') => route(client, method, staffListingSchema);
  return {
    ...reads(client),
    createListing: (listing, { idempotencyKey, signal }) =>
      client.call({
        method: 'POST',
        path: LISTINGS,
        body: { listing },
        answer: staffListingSchema,
        idempotencyKey,
        signal,
      }),
    saveListing: (id, request, options) => saved('PUT')(houseAt(id), request, options),
    changeListingStatus: (id, request, options) =>
      saved('POST')(houseAt(id, '/status'), request, options),
    setListingPrices: (id, request, options) =>
      saved('PUT')(houseAt(id, '/prices'), request, options),
    featureListing: (id, request, options) =>
      saved('POST')(houseAt(id, '/feature'), request, options),
    unfeatureListing: (id, request, options) =>
      saved('POST')(houseAt(id, '/unfeature'), request, options),
    assignPhotographer: (id, request, options) =>
      saved('PUT')(houseAt(id, '/photographer'), request, options),
    reorderListingPhotos: (id, request, options) =>
      route(client, 'PUT', photoOrderSchema)(houseAt(id, '/media/order'), request, options),
  };
};
