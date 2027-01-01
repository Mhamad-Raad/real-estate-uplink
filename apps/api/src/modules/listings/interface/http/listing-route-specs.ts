import { createRoute, z } from '@hono/zod-openapi';
import {
  assignPhotographerRequestSchema,
  changeListingStatusRequestSchema,
  createListingRequestSchema,
  featureListingRequestSchema,
  housePhotographersSchema,
  idSchema,
  listingHistoryPageSchema,
  pageQuerySchema,
  pageSchema,
  priceHistoryPageSchema,
  saveListingRequestSchema,
  setListingPricesRequestSchema,
  staffListingSchema,
  staffListingSearchParamsSchema,
  unfeatureListingRequestSchema,
} from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import { errorContent, jsonBody, jsonContent } from '../../../../shared/http/router.ts';

const READ_FAILURES = {
  400: errorContent('The request does not match its schema'),
  401: errorContent('Not signed in'),
  403: errorContent('Not allowed'),
};
const WRITE_FAILURES = {
  ...READ_FAILURES,
  404: errorContent('No such house'),
  409: errorContent('Changed by someone else'),
  422: errorContent('A house, price or status rule was broken'),
  429: errorContent('Too many writes'),
  503: errorContent('The exchange rate is not set up yet'),
};
const idParams = z.object({ id: idSchema });
/** The version the client read, as the ETag it got; the body's `version` must agree. */
const ifMatch = z.object({ 'if-match': z.string().max(32).optional() });
const listing = (description: string) => jsonContent(staffListingSchema, description);

const write = <Body extends z.ZodType>(
  method: 'post' | 'put',
  path: string,
  summary: string,
  body: Body,
  middleware: readonly MiddlewareHandler<AppEnv>[],
) =>
  createRoute({
    method,
    path,
    tags: ['listings'],
    summary,
    middleware: [...middleware],
    request: { params: idParams, headers: ifMatch, body: jsonBody(body) },
    responses: { 200: listing('The house as saved'), ...WRITE_FAILURES },
  });

/** The reads: the Houses table, one house, its price and change history and who it can go to. */
export const listingReadSpecs = {
  list: createRoute({
    method: 'get',
    path: '/v1/staff/listings',
    tags: ['listings'],
    summary: 'The Houses table: filters, sort and a cursor',
    request: { query: staffListingSearchParamsSchema },
    responses: {
      200: jsonContent(pageSchema(staffListingSchema), 'A page of houses'),
      ...READ_FAILURES,
      422: errorContent('The cursor is not valid for this list'),
    },
  }),
  get: createRoute({
    method: 'get',
    path: '/v1/staff/listings/{id}',
    tags: ['listings'],
    summary: 'One house',
    request: { params: idParams },
    responses: { 200: listing('The house'), ...READ_FAILURES, 404: errorContent('No such house') },
  }),
  priceHistory: createRoute({
    method: 'get',
    path: '/v1/staff/listings/{id}/prices',
    tags: ['listings'],
    summary: 'The price history, newest change first',
    request: { params: idParams, query: pageQuerySchema },
    responses: {
      200: jsonContent(priceHistoryPageSchema, 'A page of price changes'),
      ...READ_FAILURES,
      404: errorContent('No such house'),
      422: errorContent('The cursor is not valid for this list'),
    },
  }),
  history: createRoute({
    method: 'get',
    path: '/v1/staff/listings/{id}/history',
    tags: ['listings'],
    summary: 'Who changed the house, when and what, newest change first',
    request: { params: idParams, query: pageQuerySchema },
    responses: {
      200: jsonContent(listingHistoryPageSchema, 'A page of changes'),
      ...READ_FAILURES,
      404: errorContent('No such house'),
      422: errorContent('The cursor is not valid for this list'),
    },
  }),
  photographers: createRoute({
    method: 'get',
    path: '/v1/staff/listings/{id}/photographers',
    tags: ['listings'],
    summary: 'Who the house can go to, and who has it, by name',
    request: { params: idParams },
    responses: {
      200: jsonContent(housePhotographersSchema, 'The photographers'),
      ...READ_FAILURES,
      404: errorContent('No such house'),
    },
  }),
};

const PATH = '/v1/staff/listings/{id}';

/** The writes. `writes` runs first on each (the rate limit); `create` adds the idempotency key. */
export const listingWriteSpecs = (
  writes: readonly MiddlewareHandler<AppEnv>[],
  create: readonly MiddlewareHandler<AppEnv>[],
) => ({
  create: createRoute({
    method: 'post',
    path: '/v1/staff/listings',
    tags: ['listings'],
    summary: 'Add a house as a draft (send an Idempotency-Key)',
    middleware: [...writes, ...create],
    request: { body: jsonBody(createListingRequestSchema) },
    responses: { 201: listing('The new house'), ...WRITE_FAILURES },
  }),
  update: write('put', PATH, 'Save the whole house', saveListingRequestSchema, writes),
  setPrices: write('put', `${PATH}/prices`, 'Set the price', setListingPricesRequestSchema, writes),
  changeStatus: write(
    'post',
    `${PATH}/status`,
    'Move the house to another status',
    changeListingStatusRequestSchema,
    writes,
  ),
  feature: write(
    'post',
    `${PATH}/feature`,
    'Feature the house',
    featureListingRequestSchema,
    writes,
  ),
  unfeature: write(
    'post',
    `${PATH}/unfeature`,
    'Take the house out of the Featured row',
    unfeatureListingRequestSchema,
    writes,
  ),
  assignPhotographer: write(
    'put',
    `${PATH}/photographer`,
    'Give the house to a photographer, or to nobody',
    assignPhotographerRequestSchema,
    writes,
  ),
});
