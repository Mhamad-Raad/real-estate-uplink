import { PAGE_LIMIT, staffListingRequestOf } from '@uplink/contracts';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { createRouter } from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import { DomainError } from '../../../../shared/kernel/errors.ts';
import type {
  createAssignPhotographer,
  createListHousePhotographers,
} from '../../application/assign-photographer.ts';
import type { createChangeListingStatus } from '../../application/change-listing-status.ts';
import type { createCreateListing } from '../../application/create-listing.ts';
import type {
  createFeatureListing,
  createUnfeatureListing,
} from '../../application/feature-listing.ts';
import type { createListListingHistory } from '../../application/listing-history.ts';
import type {
  createGetStaffListing,
  createListingViews,
  createListPriceHistory,
  createListStaffListings,
} from '../../application/read-listings.ts';
import type { createSetListingPrices } from '../../application/set-listing-prices.ts';
import type { createUpdateListing } from '../../application/update-listing.ts';
import type { Listing } from '../../domain/listing.ts';
import {
  decodeCursor,
  decodeHistoryCursor,
  encodeCursor,
  encodeHistoryCursor,
  houseListOf,
  priceListOf,
} from './listing-cursor.ts';
import { answerWith } from './listing-answer.ts';
import {
  presentHistoryEntry,
  presentPhotographer,
  presentPriceChange,
  presentStaffListing,
} from './listing-presenters.ts';
import { listingReadSpecs, listingWriteSpecs } from './listing-route-specs.ts';

export type ListingUseCases = {
  readonly listListings: ReturnType<typeof createListStaffListings>;
  readonly getListing: ReturnType<typeof createGetStaffListing>;
  readonly listingViews: ReturnType<typeof createListingViews>;
  readonly listPriceHistory: ReturnType<typeof createListPriceHistory>;
  readonly listHistory: ReturnType<typeof createListListingHistory>;
  readonly createListing: ReturnType<typeof createCreateListing>;
  readonly updateListing: ReturnType<typeof createUpdateListing>;
  readonly setListingPrices: ReturnType<typeof createSetListingPrices>;
  readonly changeListingStatus: ReturnType<typeof createChangeListingStatus>;
  readonly featureListing: ReturnType<typeof createFeatureListing>;
  readonly unfeatureListing: ReturnType<typeof createUnfeatureListing>;
  readonly assignPhotographer: ReturnType<typeof createAssignPhotographer>;
  readonly listHousePhotographers: ReturnType<typeof createListHousePhotographers>;
};

export type ListingRouteGuards = {
  /** Runs first on every write: the rate limit per staff member. */
  readonly writes: readonly MiddlewareHandler<AppEnv>[];
  /** Runs next on a new house: the idempotency key, as a new house takes a code. */
  readonly create: readonly MiddlewareHandler<AppEnv>[];
};

/** The If-Match header disagrees with the version in the body. */
export class IfMatchMismatchError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';

  constructor() {
    super('If-Match does not name the version in the body', { rule: 'if_match' });
  }
}

const ETAG = /^(?:W\/)?"(\d{1,10})"$/;

/** Whether an If-Match header, when sent, names `version`; `*` names any. */
const matches = (ifMatch: string | undefined, version: number) => {
  if (ifMatch === undefined) return true;
  const value = ifMatch.trim();
  return value === '*' || Number(ETAG.exec(value)?.[1]) === version;
};

/** The write's target: the house in the path, at the version in the body. */
const targetOf = <Body extends { readonly version: number }>(
  ifMatch: string | undefined,
  body: Body,
  id: string,
) => {
  if (!matches(ifMatch, body.version)) throw new IfMatchMismatchError();
  return { ...body, id };
};

const readRoutes = (useCases: ListingUseCases, mediaUrl: MediaUrl) => {
  const specs = listingReadSpecs;
  return createRouter()
    .openapi(specs.list, async (c) => {
      const { query, page } = staffListingRequestOf(c.req.valid('query'));
      const list = houseListOf(query);
      const after = decodeCursor(list, page.cursor);
      const slice = { after, limit: page.limit ?? PAGE_LIMIT.default };
      const found = await useCases.listListings(staffContextOf(c), query, slice);
      const items = found.items.map((view) => presentStaffListing(view, mediaUrl));
      const nextCursor = found.next === null ? null : encodeCursor(list, found.next);
      return c.json({ items, nextCursor }, 200);
    })
    .openapi(specs.get, async (c) => {
      const view = await useCases.getListing(staffContextOf(c), c.req.valid('param').id);
      return answerWith(mediaUrl)(c, view, 200);
    })
    .openapi(specs.priceHistory, async (c) => {
      const { cursor, limit } = c.req.valid('query');
      const id = c.req.valid('param').id;
      const list = priceListOf(id);
      const slice = { after: decodeCursor(list, cursor), limit: limit ?? PAGE_LIMIT.default };
      const page = await useCases.listPriceHistory(staffContextOf(c), id, slice);
      const nextCursor = page.next === null ? null : encodeCursor(list, page.next);
      return c.json({ items: page.items.map(presentPriceChange), nextCursor }, 200);
    })
    .openapi(specs.history, async (c) => {
      const { cursor, limit } = c.req.valid('query');
      const id = c.req.valid('param').id;
      const slice = { after: decodeHistoryCursor(id, cursor), limit: limit ?? PAGE_LIMIT.default };
      const page = await useCases.listHistory(staffContextOf(c), id, slice);
      const nextCursor = page.next === null ? null : encodeHistoryCursor(id, page.next);
      return c.json({ items: page.items.map(presentHistoryEntry), nextCursor }, 200);
    });
};

const viewOf = async (useCases: ListingUseCases, c: Context<AppEnv>, listing: Listing) => {
  const [view] = await useCases.listingViews(staffContextOf(c), [listing]);
  if (view === undefined) throw new Error('A saved house has no view');
  return view;
};

const createRoutes = (
  useCases: ListingUseCases,
  guards: ListingRouteGuards,
  mediaUrl: MediaUrl,
) => {
  const specs = listingWriteSpecs(guards.writes, guards.create);
  return createRouter().openapi(specs.create, async (c) => {
    const created = await useCases.createListing(staffContextOf(c), c.req.valid('json').listing);
    return answerWith(mediaUrl)(c, await viewOf(useCases, c, created), 201);
  });
};

const versionedRoutes = (
  useCases: ListingUseCases,
  guards: ListingRouteGuards,
  mediaUrl: MediaUrl,
) => {
  const specs = listingWriteSpecs(guards.writes, guards.create);
  const saved = async (c: Context<AppEnv>, listing: Listing) =>
    answerWith(mediaUrl)(c, await viewOf(useCases, c, listing), 200);
  return createRouter()
    .openapi(specs.update, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      return saved(c, await useCases.updateListing(staffContextOf(c), target));
    })
    .openapi(specs.setPrices, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      return saved(c, await useCases.setListingPrices(staffContextOf(c), target));
    })
    .openapi(specs.changeStatus, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      return saved(c, await useCases.changeListingStatus(staffContextOf(c), target));
    })
    .openapi(specs.feature, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      return saved(c, await useCases.featureListing(staffContextOf(c), target));
    })
    .openapi(specs.unfeature, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      return saved(c, await useCases.unfeatureListing(staffContextOf(c), target));
    });
};

const photographerRoutes = (
  useCases: ListingUseCases,
  guards: ListingRouteGuards,
  mediaUrl: MediaUrl,
) =>
  createRouter()
    .openapi(listingReadSpecs.photographers, async (c) => {
      const id = c.req.valid('param').id;
      const found = await useCases.listHousePhotographers(staffContextOf(c), id);
      return c.json(found.map(presentPhotographer), 200);
    })
    .openapi(listingWriteSpecs(guards.writes, guards.create).assignPhotographer, async (c) => {
      const target = targetOf(
        c.req.valid('header')['if-match'],
        c.req.valid('json'),
        c.req.valid('param').id,
      );
      const saved = await useCases.assignPhotographer(staffContextOf(c), target);
      return answerWith(mediaUrl)(c, await viewOf(useCases, c, saved), 200);
    });

/** The staff house routes. Answers carry the house's version as their ETag. */
export const createStaffListingRoutes = (
  useCases: ListingUseCases,
  guards: ListingRouteGuards,
  mediaUrl: MediaUrl,
) =>
  createRouter()
    .route('/', readRoutes(useCases, mediaUrl))
    .route('/', createRoutes(useCases, guards, mediaUrl))
    .route('/', versionedRoutes(useCases, guards, mediaUrl))
    .route('/', photographerRoutes(useCases, guards, mediaUrl));
