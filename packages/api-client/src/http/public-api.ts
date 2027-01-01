import {
  appConfigSchema,
  areaSchema,
  listingCardSchema,
  listingDetailSchema,
  listingSearchParams,
  mapPinSchema,
  pageSchema,
  tourSchema,
} from '@uplink/contracts';
import { z } from 'zod';
import type { PublicApi } from '../port.ts';
import { type HttpClient, route } from './http-client.ts';

/** The public routes the API has so far; the rest of `PublicApi` follows as its routes land. */
export type HttpPublicMethods =
  | 'getAppConfig'
  | 'listAreas'
  | 'searchListings'
  | 'listMapPins'
  | 'getListing'
  | 'getTour'
  | 'listSimilar';

const areasSchema = z.array(areaSchema);
const cardsSchema = z.array(listingCardSchema);
const cardPageSchema = pageSchema(listingCardSchema);
const pinsSchema = z.array(mapPinSchema);
const LISTINGS = '/v1/public/listings';
const houseAt = (code: string, rest = '') => `${LISTINGS}/${encodeURIComponent(code)}${rest}`;

const houseCalls = (
  client: HttpClient,
): Pick<
  PublicApi,
  'searchListings' | 'listMapPins' | 'getListing' | 'getTour' | 'listSimilar'
> => ({
  searchListings: (filters, page, options) =>
    client.call({
      method: 'GET',
      path: LISTINGS,
      query: listingSearchParams(filters, page),
      answer: cardPageSchema,
      signal: options?.signal,
    }),
  listMapPins: (filters, options) =>
    client.call({
      method: 'GET',
      path: '/v1/public/map-pins',
      query: listingSearchParams(filters),
      answer: pinsSchema,
      signal: options?.signal,
    }),
  getListing: (code, options) =>
    route(client, 'GET', listingDetailSchema)(houseAt(code), undefined, options),
  getTour: (code, locale, options) =>
    client.call({
      method: 'GET',
      path: houseAt(code, '/tour'),
      query: { locale },
      answer: tourSchema,
      signal: options?.signal,
    }),
  listSimilar: (code, options) =>
    route(client, 'GET', cardsSchema)(houseAt(code, '/similar'), undefined, options),
});

export const httpPublicApi = (client: HttpClient): Pick<PublicApi, HttpPublicMethods> => ({
  ...houseCalls(client),
  getAppConfig: (options) =>
    client.call({
      method: 'GET',
      path: '/v1/public/app-config',
      answer: appConfigSchema,
      signal: options?.signal,
    }),
  listAreas: (cityId, options) =>
    client.call({
      method: 'GET',
      path: '/v1/public/areas',
      query: { cityId },
      answer: areasSchema,
      signal: options?.signal,
    }),
});
