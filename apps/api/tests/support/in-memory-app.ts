import { createApp } from '../../src/app.ts';
import { RateLimitedError } from '../../src/shared/kernel/errors.ts';
import { STAFF_ROLES, type StaffRole } from '../../src/shared/kernel/permissions/index.ts';
import type { RateLimitRule } from '../../src/shared/kernel/rate-limit.ts';
import { STAFF_ID } from './area-fixtures.ts';
import { inMemoryUseCases } from './in-memory-use-cases.ts';
import { memoryLogger } from './logger.ts';
import { inMemoryAuth } from './in-memory-auth-app.ts';

const isRole = (value: string): value is StaffRole =>
  (STAFF_ROLES as readonly string[]).includes(value);

/** The id each role signs in with; the owner is the areas tests' `STAFF_ID`. */
export const TEST_STAFF_IDS: Readonly<Record<StaffRole, string>> = {
  owner: STAFF_ID,
  admin: '00000000-0000-7000-8000-0000000000f2',
  agent: '00000000-0000-7000-8000-0000000000f3',
  photographer: '00000000-0000-7000-8000-0000000000f4',
  viewer: '00000000-0000-7000-8000-0000000000f5',
};

const testActorOf = (header: string | undefined) =>
  header === undefined || !isRole(header) ? null : { id: TEST_STAFF_IDS[header], role: header };

/** No proxy, the dashboard the staff routes expect, and the media host. */
export const TEST_ADDRESSES = {
  TRUST_PROXY: 0,
  DASHBOARD_ORIGIN: 'http://localhost:3000',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
};

export const TEST_LIMITS = {
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
  RATE_LIMIT_PUBLIC_LISTINGS_PER_MINUTE: 600,
  RATE_LIMIT_PUBLIC_MAP_PINS_PER_MINUTE: 600,
  RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE: 600,
  RATE_LIMIT_PUBLIC_SIMILAR_PER_MINUTE: 600,
};

/**
 * The HTTP app on in-memory use cases. The rate limiter refuses every hit after `limit`, and the
 * header `X-Test-Staff: <role>` signs in as that role, with its id from `TEST_STAFF_IDS`.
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
    resolveActor: (c) => Promise.resolve(testActorOf(c.req.header('X-Test-Staff'))),
  });
  return { app, hits, memory };
};
