import { areas, listings, tours } from '@uplink/db';
import { and, eq, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ViewScope } from '../../../shared/kernel/permissions/index.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type {
  ListingPosition,
  StaffListingFilter,
  StaffListingOrder,
  StaffListingSearch,
} from '../application/read-ports.ts';
import {
  agreement,
  agreementOfListing,
  listingSelection,
  listingsOf,
  tourOfListing,
} from './listing-reads.ts';
import { atMicros, microsOf } from './micros.ts';

const parent = alias(areas, 'parent_area');

const codeNumber = sql`substring(${listings.code} from 5)::int`;

/** What each order sorts on, as a column (for the index) and as the whole number of a position. */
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
        at: (key: number) => sql`${key}::bigint`,
      };
    case 'code':
      return {
        column: codeNumber,
        key: sql<string>`${codeNumber}::text`,
        at: (key: number) => sql`${key}::int`,
      };
    default:
      return assertNever(by);
  }
};

/** `word` anywhere in a text, as a LIKE pattern, so the trigram indexes can serve it. */
const containing = (word: string) => `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

/** A word is found in the house's own text, its area's, or, for a neighbourhood, its city's. */
const hasWord = (word: string) => {
  const pattern = containing(word);
  return or(
    like(listings.searchText, pattern),
    like(areas.searchText, pattern),
    and(eq(areas.kind, 'neighborhood'), like(parent.searchText, pattern)),
  );
};

const inCity = (cityId: string) =>
  or(
    and(eq(areas.id, cityId), eq(areas.kind, 'city')),
    and(eq(areas.parentId, cityId), eq(areas.kind, 'neighborhood')),
  );

const inScope = (scope: ViewScope) => {
  switch (scope.kind) {
    case 'all':
      return undefined;
    case 'assignedTo':
      return eq(listings.photographerId, scope.staffId);
    default:
      return assertNever(scope);
  }
};

const whereOf = (filter: StaffListingFilter, scope: ViewScope): SQL | undefined =>
  and(
    isNull(listings.deletedAt),
    inScope(scope),
    filter.status === undefined ? undefined : eq(listings.status, filter.status),
    filter.deal === undefined ? undefined : eq(listings.deal, filter.deal),
    filter.propertyType === undefined ? undefined : eq(listings.propertyType, filter.propertyType),
    filter.areaId === undefined ? undefined : eq(listings.areaId, filter.areaId),
    filter.code === undefined ? undefined : eq(listings.code, filter.code),
    filter.cityId === undefined ? undefined : inCity(filter.cityId),
    ...filter.words.map(hasWord),
  );

/** Rows after `after` in this order: the next page of a keyset. */
const afterOf = (order: StaffListingOrder, after: ListingPosition | null) => {
  if (after === null) return undefined;
  const { column, at } = sortOf(order.by);
  const position = sql`(${at(after.key)}, ${after.id}::uuid)`;
  return order.order === 'asc'
    ? sql`(${column}, ${listings.id}) > ${position}`
    : sql`(${column}, ${listings.id}) < ${position}`;
};

/** The Houses table on Postgres: one query for the page, one for its photos. */
export const createDrizzleListingSearch = (executor: () => Executor): StaffListingSearch => ({
  list: async (filter, order, scope, { after, limit }) => {
    const db = executor();
    const { column, key } = sortOf(order.by);
    const direction = order.order === 'asc' ? sql`asc` : sql`desc`;
    const selected = await db
      .select({ ...listingSelection, key })
      .from(listings)
      .innerJoin(areas, eq(areas.id, listings.areaId))
      .leftJoin(parent, eq(parent.id, areas.parentId))
      .leftJoin(tours, tourOfListing)
      .leftJoin(agreement, agreementOfListing)
      .where(and(whereOf(filter, scope), afterOf(order, after)))
      .orderBy(sql`${column} ${direction}`, sql`${listings.id} ${direction}`)
      .limit(limit + 1);
    const page = selected.slice(0, limit);
    const last = page.at(-1);
    return {
      items: await listingsOf(db, page),
      next:
        selected.length > limit && last !== undefined
          ? { key: Number(last.key), id: last.row.id }
          : null,
    };
  },
});
