import type { Database } from '@uplink/db';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import { createMediaUseCases } from '../../src/modules/media/application/media-use-cases.ts';
import { createDrizzleMediaListings } from '../../src/modules/media/infrastructure/drizzle-media-listings.ts';
import { createDrizzleMediaRepository } from '../../src/modules/media/infrastructure/drizzle-media-repository.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import { InMemoryMediaStore } from './in-memory-media.ts';
import {
  inMemoryBackground,
  InMemoryMediaFiles,
  InMemoryUploadStorage,
} from './in-memory-media-storage.ts';

/**
 * The media use cases on real rows with storage and jobs in memory, for tests that change the
 * photos of a house and send no file.
 */
export const mediaRowsOnly = (db: Database) => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const store = new InMemoryMediaStore();
  return createMediaUseCases({
    media: createDrizzleMediaRepository(executor),
    listings: createDrizzleMediaListings(executor),
    audit: createAuditTrail(createDrizzleAuditLog(executor), systemClock),
    transactions,
    storage: new InMemoryUploadStorage(),
    files: new InMemoryMediaFiles(),
    jobs: store.jobs,
    clock: systemClock,
    background: inMemoryBackground().background,
  });
};
