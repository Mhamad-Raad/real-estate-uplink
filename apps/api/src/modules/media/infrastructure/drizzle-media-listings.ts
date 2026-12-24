import { listings } from '@uplink/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { MediaListing, MediaListings } from '../application/ports.ts';

const columns = {
  id: listings.id,
  status: listings.status,
  photographerId: listings.photographerId,
  ownerAgreementMediaId: listings.ownerAgreementMediaId,
};

const live = (id: string) => and(eq(listings.id, id), isNull(listings.deletedAt));

/**
 * What the media module reads of a house, on the open transaction. A deleted house has no files
 * to work on.
 */
export const createDrizzleMediaListings = (executor: () => Executor): MediaListings => {
  const select = () => executor().select(columns).from(listings);
  return {
    find: async (id): Promise<MediaListing | null> => {
      const [row] = await select().where(live(id));
      return row ?? null;
    },
    // Not FOR UPDATE: the media trigger only bumps the version, which needs no key lock, and a
    // weaker lock does not hold up new foreign keys to the house.
    lockForMedia: async (id, options) => {
      const where = options?.deleted === true ? eq(listings.id, id) : live(id);
      const [row] = await select().where(where).for('no key update');
      return row ?? null;
    },
    versionOf: async (id) => {
      const [row] = await executor()
        .select({ version: listings.version })
        .from(listings)
        .where(eq(listings.id, id));
      if (row === undefined) throw new Error('The locked house is gone');
      return row.version;
    },
    setAgreement: async (id, mediaId) => {
      await executor()
        .update(listings)
        .set({
          ownerAgreementMediaId: mediaId,
          version: sql`${listings.version} + 1`,
          updatedAt: sql`now()`,
        })
        .where(eq(listings.id, id));
    },
  };
};
