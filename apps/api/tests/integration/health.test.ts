import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import { inMemoryMedia } from '../support/media-use-cases.ts';
import { createCheckReadiness } from '../../src/modules/health/application/check-readiness.ts';
import { createDatabaseProbe } from '../../src/modules/health/infrastructure/database-probe.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { inMemoryAuth } from '../support/in-memory-auth-app.ts';
import { memoryLogger } from '../support/logger.ts';

const env = {
  NODE_ENV: 'test' as const,
  CORS_ORIGINS: [],
  TRUST_PROXY: 0,
  DASHBOARD_ORIGIN: 'http://localhost:3000',
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
};

const appWith = (url: string) => {
  const { logger } = memoryLogger();
  const database = connectDatabase({ DATABASE_URL: url, DATABASE_POOL_MAX: 2 }, 'api', logger);
  const app = createApp({
    env,
    logger,
    socketAddress: () => undefined,
    checkReadiness: createCheckReadiness([createDatabaseProbe(database.db)], 2000),
    useCases: createUseCases(database.db, { now: () => new Date() }, inMemoryMedia().useCases),
    auth: inMemoryAuth().useCases,
    rateLimiter: inMemoryAuth().limiter,
    resolveActor: () => Promise.resolve(null),
  });
  return { app, database };
};

const live = appWith(inject('databaseUrl'));
afterAll(live.database.close);

describe('readiness against PostgreSQL', () => {
  it('is ready when the database answers', async () => {
    const res = await live.app.request('/ready');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: 'ready',
      components: [{ component: 'database', ok: true }],
    });
  });

  it('is not ready when the database is unreachable', async () => {
    const url = new URL(inject('databaseUrl'));
    url.password = 'wrong-password';
    const broken = appWith(url.toString());
    const res = await broken.app.request('/ready');
    await broken.database.close();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: 'not_ready',
      components: [{ component: 'database', ok: false }],
    });
  });
});
