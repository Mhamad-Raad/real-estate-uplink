import { randomUUID } from 'node:crypto';
import type { ListingWrite } from '@uplink/contracts';
import { areas, listings, media } from '@uplink/db';
import { normalizeSearchText } from '@uplink/i18n';
import { eq, sql } from 'drizzle-orm';
import { createUseCases } from '../../src/app.ts';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import type { ListingWriteDependencies } from '../../src/modules/listings/application/listing-writes.ts';
import { createDrizzleListingAreas } from '../../src/modules/listings/infrastructure/drizzle-listing-areas.ts';
import { createDrizzleListingRepository } from '../../src/modules/listings/infrastructure/drizzle-listing-repository.ts';
import { createDrizzlePriceHistory } from '../../src/modules/listings/infrastructure/drizzle-price-history.ts';
import { createSettingsExchangeRate } from '../../src/modules/listings/infrastructure/settings-exchange-rate.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import type { Actor } from '../../src/shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../src/shared/kernel/staff-context.ts';
import { CITY_ID, NEIGHBOURHOOD_ID } from './area-fixtures.ts';
import { listingWrite } from './listing-fixtures.ts';
import { inMemoryMedia } from './media-use-cases.ts';
import { routeDatabase, type RouteDatabaseOptions } from './route-database.ts';

export const as = (actor: Actor): StaffContext => ({
  actor,
  ip: '203.0.113.7',
  requestId: `request-${actor.role}`,
});

/** A word no other test uses, so a search finds only this test's houses. */
export const uniqueWord = () => `w${randomUUID().replaceAll('-', '').slice(0, 12)}`;

/** A new house in the fixtures' neighbourhood, titled so a search can find it. */
export const houseIn = (title: string, overrides: Partial<ListingWrite> = {}): ListingWrite =>
  listingWrite({ areaId: NEIGHBOURHOOD_ID, title: { ckb: title, en: title }, ...overrides });

/**
 * The route database with the listings use cases on it, as `createUseCases` wires them, and the
 * write dependencies on the same transactions, for tests that swap one of them for a failing one.
 */
export const listingDatabase = async (name: string, options: RouteDatabaseOptions = {}) => {
  const database = await routeDatabase(name, options);
  const { db } = database;
  const clock = { now: () => new Date() };
  const { transactions, executor } = createDrizzleTransactions(db);
  const writes: ListingWriteDependencies = {
    listings: createDrizzleListingRepository(executor),
    areas: createDrizzleListingAreas(executor),
    priceHistory: createDrizzlePriceHistory(executor),
    exchangeRate: createSettingsExchangeRate(executor),
    audit: createAuditTrail(createDrizzleAuditLog(executor), clock),
    transactions,
    clock,
  };
  const useCases = createUseCases(db, clock, inMemoryMedia().fileUseCases).listings;

  /** A neighbourhood of the test's own, named so its search text holds `word`. */
  const addNeighbourhood = async (word: string) => {
    const id = randomUUID();
    const name = { ckb: word, en: word };
    await db.insert(areas).values({
      id,
      parentId: CITY_ID,
      kind: 'neighborhood',
      nameI18n: name,
      aliases: [],
      centroid: { lat: 35.57, lng: 45.39 },
      searchText: normalizeSearchText(word),
    });
    return id;
  };

  /** A photo row of the house, as the media worker leaves it; sample files unless told. */
  const addPhoto = async (
    listingId: string | null,
    status: 'ready' | 'processing' | 'uploading' = 'ready',
    variantPrefix = 'samples/photos',
  ) => {
    const key = `listings/${randomUUID()}.jpg`;
    const [row] = await db
      .insert(media)
      .values({
        listingId,
        kind: 'photo',
        storageKey: key,
        status,
        width: 1200,
        height: 900,
        variants: [{ width: 600, key: `${variantPrefix}/${randomUUID()}.jpg` }],
        isPrivate: false,
      })
      .returning({ id: media.id });
    if (row === undefined) throw new Error('No photo row');
    return row.id;
  };

  const stampOf = async (id: string) => {
    const [row] = await db
      .select({ version: listings.version, updatedAt: listings.updatedAt })
      .from(listings)
      .where(eq(listings.id, id));
    if (row === undefined) throw new Error(`No house ${id}`);
    return row;
  };
  const versionOf = async (id: string) => (await stampOf(id)).version;

  /** Holds a house's row on the open transaction, as a photo change does. */
  const lockHouse = async (id: string) => {
    await executor()
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.id, id))
      .for('no key update');
  };

  const locationOf = async (id: string) => {
    const result = await db.execute<{ same: boolean }>(
      sql`select ST_Equals(location::geometry, public_location::geometry) as same
          from listings where id = ${id}`,
    );
    return result.rows[0];
  };

  return {
    ...database,
    useCases,
    writes,
    transactions,
    addNeighbourhood,
    addPhoto,
    versionOf,
    stampOf,
    locationOf,
    lockHouse,
  };
};
