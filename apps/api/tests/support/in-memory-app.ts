import { createApp } from '../../src/app.ts';
import { RateLimitedError } from '../../src/shared/kernel/errors.ts';
import type { RateLimitRule } from '../../src/shared/kernel/rate-limit.ts';
import { STAFF_ID } from './area-fixtures.ts';
import { inMemoryUseCases } from './in-memory-use-cases.ts';
import { memoryLogger } from './logger.ts';
import { inMemoryAuth } from './in-memory-auth-app.ts';

/** No proxy, the dashboard the staff routes expect, and the media host. */
export const TEST_ADDRESSES = {
  TRUST_PROXY: 0,
  DASHBOARD_ORIGIN: 'http://localhost:3000',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
};

export const TEST_LIMITS = {
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
};

/**
 * The HTTP app on in-memory use cases. The rate limiter refuses every hit after `limit`, and the
 * header `X-Test-Staff: owner` signs in as an owner.
 */
export const inMemoryApp = (limit = Number.POSITIVE_INFINITY) => {
  const hits: { rule: RateLimitRule; subject: string }[] = [];
  const memory = inMemoryUseCases();
  const app = createApp({
    env: { NODE_ENV: 'test', ...TEST_LIMITS, CORS_ORIGINS: [], ...TEST_ADDRESSES },
    logger: memoryLogger().logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
    useCases: memory.useCases,
    auth: inMemoryAuth().useCases,
    rateLimiter: (rule, subject) => {
      hits.push({ rule, subject });
      return hits.length > limit ? Promise.reject(new RateLimitedError(30)) : Promise.resolve();
    },
    resolveActor: (c) =>
      Promise.resolve(
        c.req.header('X-Test-Staff') === 'owner' ? { id: STAFF_ID, role: 'owner' } : null,
      ),
  });
  return { app, hits, memory };
};
