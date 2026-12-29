import { listings, tours } from '@uplink/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingRepository } from '../application/ports.ts';
import { newRowOf, writableColumns } from './listing-columns.ts';
import {
  agreement,
  agreementOfListing,
  listingSelection,
  listingsOf,
  tourOfListing,
} from './listing-reads.ts';

/** Houses in Postgres, always on the open unit of work. */
export const createDrizzleListingRepository = (executor: () => Executor): ListingRepository => ({
  nextIdentity: async () => {
    const result = await executor().execute<{ id: string; number: string }>(
      sql`select uuidv7() as id, nextval('listing_code_seq') as number`,
    );
    const [row] = result.rows;
    if (row === undefined) throw new Error('The code sequence returned nothing');
    return { id: row.id, codeNumber: Number(row.number) };
  },
  findById: async (id) => {
    const db = executor();
    const selected = await db
      .select(listingSelection)
      .from(listings)
      .leftJoin(tours, tourOfListing)
      .leftJoin(agreement, agreementOfListing)
      .where(and(eq(listings.id, id), isNull(listings.deletedAt)));
    const [listing] = await listingsOf(db, selected);
    return listing ?? null;
  },
  insert: async (row) => {
    await executor().insert(listings).values(newRowOf(row));
  },
  // Writes over the version read only. The photos, tour and agreement are not columns it writes.
  update: async (row, expectedVersion) => {
    const saved = await executor()
      .update(listings)
      .set(writableColumns(row))
      .where(
        and(
          eq(listings.id, row.listing.id),
          eq(listings.version, expectedVersion),
          isNull(listings.deletedAt),
        ),
      )
      .returning({ id: listings.id });
    return saved.length === 1;
  },
});
