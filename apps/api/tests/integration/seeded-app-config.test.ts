import { createScratchDatabase, seedSamples } from '@uplink/db/testing';
import { createDatabase } from '@uplink/db';
import { createSamples } from '@uplink/contracts/samples';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import { inMemoryMedia } from '../support/media-use-cases.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { TEST_ADDRESSES, TEST_LIMITS } from '../support/in-memory-app.ts';
import { memoryLogger } from '../support/logger.ts';
import { inMemoryAuth } from '../support/in-memory-auth-app.ts';

const urls = await createScratchDatabase(inject('ownerUrl'), 'seeded_app_config');
const samples = createSamples();
const owner = createDatabase({
  url: urls.ownerUrl,
  maxConnections: 1,
  applicationName: 'uplink-seed-test',
  onConnectionError: () => undefined,
});
await seedSamples(owner.db, samples);
await owner.close();

const { db, close } = connectDatabase(
  { DATABASE_URL: urls.appUrl, DATABASE_POOL_MAX: 2 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const app = createApp({
  env: { NODE_ENV: 'test', ...TEST_LIMITS, CORS_ORIGINS: [], ...TEST_ADDRESSES },
  logger: memoryLogger().logger,
  socketAddress: () => '203.0.113.7',
  checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
  useCases: createUseCases(db, { now: () => new Date() }, inMemoryMedia().useCases),
  auth: inMemoryAuth().useCases,
  rateLimiter: () => Promise.resolve(),
  resolveActor: () => Promise.resolve(null),
});

describe('a seeded database', () => {
  it('serves the sample app config', async () => {
    const res = await app.request('/v1/public/app-config');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(samples.appConfig);
  });
});
