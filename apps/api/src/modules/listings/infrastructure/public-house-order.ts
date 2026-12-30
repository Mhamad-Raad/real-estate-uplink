import type { ListingSort } from '@uplink/contracts';
import { listings, listingScores } from '@uplink/db';
import { type SQL, sql } from 'drizzle-orm';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { PublicPosition } from '../application/public-read-ports.ts';
import { atMicros } from './micros.ts';

const publishedAt = sql`${listings.publishedAt}`;

/** Houses without a score count as 0. One look-up by primary key per house. */
const hotScore = sql`coalesce((select ${listingScores.hotScore} from ${listingScores}
  where ${listingScores.listingId} = ${listings.id}), 0)`;

type SortKey = {
  readonly column: SQL;
  readonly direction: 'asc' | 'desc';
  readonly at: (value: number) => SQL;
};

/** What a sort goes by before the publish time; null when it goes by the time alone. */
const sortKeyOf = (sort: ListingSort): SortKey | null => {
  switch (sort) {
    case 'newest':
      return null;
    case 'price_asc':
    case 'price_desc':
      return {
        column: sql`${listings.priceUsdCents}`,
        direction: sort === 'price_asc' ? 'asc' : 'desc',
        at: (value) => sql`${value}::bigint`,
      };
    case 'hot':
      return { column: hotScore, direction: 'desc', at: (value) => sql`${value}::float8` };
    default:
      return assertNever(sort);
  }
};

/** The value a position keeps for the sort, or null. */
export const sortValueOf = (sort: ListingSort): SQL<number | null> => {
  const key = sortKeyOf(sort);
  return key === null ? sql<null>`null::float8` : sql<number>`${key.column}::float8`;
};

/** Ties in every sort: newest first, then by code. */
export const newestFirst = [sql`${publishedAt} desc`, sql`${listings.code} asc`];

export const publicOrderOf = (sort: ListingSort): SQL[] => {
  const key = sortKeyOf(sort);
  if (key === null) return newestFirst;
  return [sql`${key.column} ${sql.raw(key.direction)}`, ...newestFirst];
};

/** The first part repeats what the second implies, as a range an index can start from. */
const afterInTime = ({ publishedAt: micros, code }: PublicPosition) => {
  const at = atMicros(micros);
  return sql`(${publishedAt} <= ${at} and (${publishedAt} < ${at} or ${listings.code} > ${code}))`;
};

/** Houses after a position in this sort: the next page of a keyset. */
export const afterPosition = (sort: ListingSort, after: PublicPosition | null) => {
  if (after === null) return undefined;
  const key = sortKeyOf(sort);
  if (key === null || after.sortValue === null) return afterInTime(after);
  const { column } = key;
  const value = key.at(after.sortValue);
  const beyond = sql.raw(key.direction === 'asc' ? '>' : '<');
  return sql`(${column} ${beyond}= ${value} and (${column} ${beyond} ${value} or ${afterInTime(after)}))`;
};
