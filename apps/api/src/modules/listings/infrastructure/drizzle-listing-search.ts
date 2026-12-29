import { listings, tours } from '@uplink/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ViewScope } from '../../../shared/kernel/permissions/index.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type {
  ListingPosition,
  ListingSlice,
  StaffListingFilter,
  StaffListingOrder,
  StaffListingSearch,
} from '../application/read-ports.ts';
import { whereOf } from './listing-search-filters.ts';
import {
  agreement,
  agreementOfListing,
  listingSelection,
  photographedListingsOf,
  tourOfListing,
} from './listing-reads.ts';
import { atMicros, microsOf } from './micros.ts';

const codeNumber = sql`substring(${listings.code} from 5)::int`;

// Positions come from cursors, so they are compared as bigint: a key past int range finds no
// rows instead of failing the cast.
const asBigint = (key: number) => sql`${key}::bigint`;

/**
 * What each order sorts on, and that value as the whole number of a position. The change time and
 * the price are plain columns, so their indexes serve the order; the code's number has no index,
 * so that order sorts every matching house, which is fine for the thousands we expect.
 */
const sortOf = (by: StaffListingOrder['by']) => {
  switch (by) {
    case 'updated':
      return {
        column: sql`${listings.updatedAt}`,
        key: microsOf(listings.updatedAt),
        at: atMicros,
      };
    case 'price':
      return {
        column: sql`${listings.priceUsdCents}`,
        key: sql<string>`${listings.priceUsdCents}::text`,
        at: asBigint,
      };
    case 'code':
      return { column: codeNumber, key: sql<string>`${codeNumber}::text`, at: asBigint };
    default:
      return assertNever(by);
  }
};

/** Rows after `after` in this order: the next page of a keyset. */
const afterOf = (order: StaffListingOrder, after: ListingPosition | null) => {
  if (after === null) return undefined;
  const { column, at } = sortOf(order.by);
  const position = sql`(${at(after.key)}, ${after.id}::uuid)`;
  return order.order === 'asc'
    ? sql`(${column}, ${listings.id}) > ${position}`
    : sql`(${column}, ${listings.id}) < ${position}`;
};

/** One page of the Houses table and one row more, which tells whether another page follows. */
export const listingPageQuery = (
  db: Executor,
  filter: StaffListingFilter,
  order: StaffListingOrder,
  scope: ViewScope,
  { after, limit }: ListingSlice,
) => {
  const { column, key } = sortOf(order.by);
  const direction = order.order === 'asc' ? sql`asc` : sql`desc`;
  return db
    .select({ ...listingSelection, key })
    .from(listings)
    .leftJoin(tours, tourOfListing)
    .leftJoin(agreement, agreementOfListing)
    .where(and(whereOf(db, filter, scope), afterOf(order, after)))
    .orderBy(sql`${column} ${direction}`, sql`${listings.id} ${direction}`)
    .limit(limit + 1);
};

/** Staff reads on Postgres: one query for the houses, one for their photos. */
export const createDrizzleListingSearch = (executor: () => Executor): StaffListingSearch => ({
  find: async (id) => {
    const db = executor();
    const selected = await db
      .select(listingSelection)
      .from(listings)
      .leftJoin(tours, tourOfListing)
      .leftJoin(agreement, agreementOfListing)
      .where(and(eq(listings.id, id), isNull(listings.deletedAt)));
    const [found] = await photographedListingsOf(db, selected);
    return found ?? null;
  },
  list: async (filter, order, scope, { after, limit }) => {
    const db = executor();
    const selected = await listingPageQuery(db, filter, order, scope, { after, limit });
    const page = selected.slice(0, limit);
    const last = page.at(-1);
    return {
      items: await photographedListingsOf(db, page),
      next:
        selected.length > limit && last !== undefined
          ? { key: Number(last.key), id: last.row.id }
          : null,
    };
  },
});
