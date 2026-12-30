import type { ListingSort } from '@uplink/contracts';
import { listings } from '@uplink/db';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type {
  PublicHouseFilter,
  PublicHouseSearch,
  PublicSlice,
  SimilarTo,
} from '../application/public-read-ports.ts';
import { dealOf } from '../domain/listing-price.ts';
import { broken, priceOf } from './listing-columns.ts';
import { readyPhotosOf } from './listing-reads.ts';
import { inCity } from './listing-search-filters.ts';
import { microsOf } from './micros.ts';
import { isPublicHouse, publicWhereOf } from './public-house-filters.ts';
import { afterPosition, newestFirst, publicOrderOf, sortValueOf } from './public-house-order.ts';
import { houseOf, pageQuery, summariesOf, summaryQuery } from './public-house-reads.ts';

/** One page of a search and one row more, which tells whether another page follows. */
export const publicPageQuery = (
  db: Executor,
  filter: PublicHouseFilter,
  sort: ListingSort,
  { after, limit }: PublicSlice,
) =>
  summaryQuery(db, {
    sortValue: sortValueOf(sort),
    publishedMicros: sql<number>`${microsOf(listings.publishedAt)}::float8`,
  })
    .where(and(publicWhereOf(db, filter), afterPosition(sort, after)))
    .orderBy(...publicOrderOf(sort))
    .limit(limit + 1);

export const publicPinsQuery = (
  db: Executor,
  filter: PublicHouseFilter,
  sort: ListingSort,
  limit: number,
) =>
  db
    .select({
      id: listings.id,
      code: listings.code,
      propertyType: listings.propertyType,
      publicPoint: listings.publicLocation,
      precision: listings.locationPrecision,
      amount: listings.ourPrice,
      currency: listings.currency,
    })
    .from(listings)
    .where(publicWhereOf(db, filter))
    .orderBy(...publicOrderOf(sort))
    .limit(limit);

/** Cash with cash, installments with installments, and rent with rent for the same period. */
const onSameTerms = ({ price: { terms } }: SimilarTo) =>
  and(
    eq(listings.deal, dealOf(terms)),
    terms.kind === 'rent'
      ? eq(listings.rentPeriod, terms.period)
      : eq(listings.payment, terms.kind),
  );

export const similarQuery = (
  db: Executor,
  subject: SimilarTo,
  { otherTypeWeight, limit }: { readonly otherTypeWeight: number; readonly limit: number },
) => {
  const distance = sql`abs(${listings.priceUsdCents} - ${subject.priceUsdCents}::bigint)
    * case when ${listings.propertyType} = ${subject.propertyType} then 1 else ${otherTypeWeight}::int end`;
  return summaryQuery(db, {})
    .where(
      and(
        isPublicHouse(db),
        inCity(db, subject.cityId),
        onSameTerms(subject),
        ne(listings.id, subject.id),
      ),
    )
    .orderBy(distance, ...newestFirst)
    .limit(limit);
};

const isPublicCode = (db: Executor, code: string) =>
  and(eq(listings.code, code), isPublicHouse(db));

/** Public reads on Postgres: one query for the houses, one for their photos. */
export const createDrizzlePublicHouses = (executor: () => Executor): PublicHouseSearch => ({
  list: async (filter, sort, slice) => {
    const db = executor();
    const selected = await publicPageQuery(db, filter, sort, slice);
    const page = selected.slice(0, slice.limit);
    const last = page.at(-1);
    return {
      items: await summariesOf(db, page),
      next:
        selected.length > slice.limit && last !== undefined
          ? { sortValue: last.sortValue, publishedAt: last.publishedMicros, code: last.code }
          : null,
    };
  },
  pins: async (filter, sort, limit) => {
    const rows = await publicPinsQuery(executor(), filter, sort, limit);
    return rows.map(({ amount, currency, ...pin }) => ({ ...pin, price: { amount, currency } }));
  },
  findByCode: async (code) => {
    const db = executor();
    const [row] = await pageQuery(db).where(isPublicCode(db, code));
    if (row === undefined) return null;
    const [cover, ...others] = (await readyPhotosOf(db, [row.id])).get(row.id)?.photos ?? [];
    return cover === undefined ? null : houseOf(row, [cover, ...others]);
  },
  findSubject: async (code) => {
    const db = executor();
    const [row] = await summaryQuery(db, {
      priceUsdCents: sql<number>`${listings.priceUsdCents}::float8`,
    }).where(isPublicCode(db, code));
    if (row === undefined) return null;
    const { id, cityId, propertyType, priceUsdCents } = row;
    if (cityId === null) return broken('public outside a city');
    return { id, cityId, propertyType, price: priceOf(row), priceUsdCents };
  },
  similar: async (subject, options) => {
    const db = executor();
    return summariesOf(db, await similarQuery(db, subject, options));
  },
});
