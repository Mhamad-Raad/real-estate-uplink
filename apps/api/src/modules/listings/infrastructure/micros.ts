import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/**
 * A time as whole microseconds since 1970, Postgres's own precision, so a page position on a
 * time never rounds and skips or repeats a row. Read back as text: it is a bigint.
 */
export const microsOf = (column: AnyColumn): SQL<string> =>
  sql<string>`(extract(epoch from ${column}) * 1000000)::bigint::text`;

/** The time of a position, exactly as `microsOf` read it. */
export const atMicros = (micros: number): SQL =>
  sql`(timestamptz 'epoch' + ${micros}::bigint * interval '1 microsecond')`;
