import { createRoute, z } from '@hono/zod-openapi';
import {
  listingCardSchema,
  listingCodeSchema,
  listingDetailSchema,
  listingFiltersOf,
  listingSearchParamsSchema,
  listingSearchRequestOf,
  mapPinSchema,
  mapPinSearchParamsSchema,
  PAGE_LIMIT,
  pageSchema,
} from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { createRouter, errorContent, jsonContent } from '../../../../shared/http/router.ts';
import { NotFoundError } from '../../../../shared/kernel/errors.ts';
import type {
  createGetPublicListing,
  createListMapPins,
  createListSimilarListings,
  createSearchPublicListings,
} from '../../application/read-public-listings.ts';
import { decodePublicCursor, encodePublicCursor } from './public-listing-cursor.ts';
import { presentCards, presentDetail, presentPin } from './public-listing-presenters.ts';

export type PublicListingUseCases = {
  readonly searchListings: ReturnType<typeof createSearchPublicListings>;
  readonly listMapPins: ReturnType<typeof createListMapPins>;
  readonly getListing: ReturnType<typeof createGetPublicListing>;
  readonly listSimilar: ReturnType<typeof createListSimilarListings>;
};

type Guard = readonly MiddlewareHandler<AppEnv>[];

/** Runs first on each read: its rate limit and the cache headers. */
export type PublicListingGuards = {
  readonly search: Guard;
  readonly mapPins: Guard;
  readonly detail: Guard;
  readonly similar: Guard;
};

const FAILURES = {
  400: errorContent('The request does not match its schema'),
  429: errorContent('Too many requests'),
};
const NO_RATE = { 503: errorContent('The exchange rate is not set up yet') };
const NO_HOUSE = { 404: errorContent('No such house, or not one customers can see') };
const codeParams = z.object({ code: listingCodeSchema });

const searchSpec = (guard: Guard) =>
  createRoute({
    method: 'get',
    path: '/v1/public/listings',
    tags: ['listings'],
    summary: 'Houses in one city: filters, sort and a cursor',
    middleware: [...guard],
    request: { query: listingSearchParamsSchema },
    responses: {
      200: jsonContent(pageSchema(listingCardSchema), 'A page of houses'),
      ...FAILURES,
      ...NO_RATE,
      422: errorContent('The cursor is not valid for this search'),
    },
  });

const mapPinsSpec = (guard: Guard) =>
  createRoute({
    method: 'get',
    path: '/v1/public/map-pins',
    tags: ['listings'],
    summary: 'The same search as compact map pins, at most 2,000; a hidden place is snapped',
    middleware: [...guard],
    request: { query: mapPinSearchParamsSchema },
    responses: {
      200: jsonContent(z.array(mapPinSchema), 'The pins'),
      ...FAILURES,
      ...NO_RATE,
    },
  });

const detailSpec = (guard: Guard) =>
  createRoute({
    method: 'get',
    path: '/v1/public/listings/{code}',
    tags: ['listings'],
    summary: 'The house page, by its code',
    middleware: [...guard],
    request: { params: codeParams },
    responses: { 200: jsonContent(listingDetailSchema, 'The house'), ...FAILURES, ...NO_HOUSE },
  });

const similarSpec = (guard: Guard) =>
  createRoute({
    method: 'get',
    path: '/v1/public/listings/{code}/similar',
    tags: ['listings'],
    summary: 'Houses like this one, in the same city and on the same terms',
    middleware: [...guard],
    request: { params: codeParams },
    responses: {
      200: jsonContent(z.array(listingCardSchema), 'At most six houses, the nearest price first'),
      ...FAILURES,
      ...NO_HOUSE,
    },
  });

/** What customers read of houses. No sign-in, and no private field in any answer. */
export const createPublicListingRoutes = (
  useCases: PublicListingUseCases,
  guards: PublicListingGuards,
  mediaUrl: MediaUrl,
) =>
  createRouter()
    .openapi(searchSpec(guards.search), async (c) => {
      const { filters, page } = listingSearchRequestOf(c.req.valid('query'));
      const after = decodePublicCursor(filters, page.cursor);
      const slice = { after, limit: page.limit ?? PAGE_LIMIT.default };
      const found = await useCases.searchListings(filters, slice);
      const nextCursor = found.next === null ? null : encodePublicCursor(filters, found.next);
      return c.json({ items: presentCards(found.items, mediaUrl), nextCursor }, 200);
    })
    .openapi(mapPinsSpec(guards.mapPins), async (c) => {
      const pins = await useCases.listMapPins(listingFiltersOf(c.req.valid('query')));
      return c.json(pins.map(presentPin), 200);
    })
    .openapi(detailSpec(guards.detail), async (c) => {
      const house = await useCases.getListing(c.req.valid('param').code);
      const detail = presentDetail(house, mediaUrl);
      if (detail === null) throw new NotFoundError('listing');
      return c.json(detail, 200);
    })
    .openapi(similarSpec(guards.similar), async (c) => {
      const houses = await useCases.listSimilar(c.req.valid('param').code);
      return c.json(presentCards(houses, mediaUrl), 200);
    });
