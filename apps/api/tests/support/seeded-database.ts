import { createDatabase, type Database } from '@uplink/db';
import { createScratchDatabase, seedSamples } from '@uplink/db/testing';
import { createSamples, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { inject } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import type { StaffRole } from '../../src/shared/kernel/permissions/index.ts';
import { TEST_ADDRESSES, TEST_LIMITS } from './in-memory-app.ts';
import { inMemoryAuth } from './in-memory-auth-app.ts';
import { inMemoryMedia } from './media-use-cases.ts';
import { memoryLogger } from './logger.ts';

const OWNER = { id: '00000000-0000-7000-8000-0000000002f1', role: 'owner' as StaffRole };

/**
 * A database of the file's own holding the sample data, and the app on it. The clock stands at
 * the samples' own time, so what runs out (a Featured place) does so as in the sample adapter.
 * The header `X-Test-Staff: owner` signs in as an owner. `prepare` adds more as the owner first.
 */
export const seededDatabase = async (
  name: string,
  prepare: (owner: Database) => Promise<void> = () => Promise.resolve(),
) => {
  const urls = await createScratchDatabase(inject('ownerUrl'), name);
  const samples = createSamples();
  const owner = createDatabase({
    url: urls.ownerUrl,
    maxConnections: 1,
    applicationName: 'uplink-seed-test',
    onConnectionError: () => undefined,
  });
  await seedSamples(owner.db, samples);
  await prepare(owner.db);
  await owner.close();
  const { db, close } = connectDatabase(
    { DATABASE_URL: urls.appUrl, DATABASE_POOL_MAX: 2 },
    'api',
    memoryLogger().logger,
  );
  const app = createApp({
    env: { NODE_ENV: 'test', ...TEST_LIMITS, CORS_ORIGINS: [], ...TEST_ADDRESSES },
    logger: memoryLogger().logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
    useCases: createUseCases(db, { now: () => SAMPLE_EPOCH }, inMemoryMedia().fileUseCases),
    auth: inMemoryAuth().useCases,
    rateLimiter: () => Promise.resolve(),
    resolveActor: (c) => Promise.resolve(c.req.header('X-Test-Staff') === 'owner' ? OWNER : null),
  });
  return { db, close, app, samples };
};
