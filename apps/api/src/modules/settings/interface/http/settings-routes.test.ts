import { appConfigSchema, staffSettingsSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { AT, CITY_ID, MAP_VIEW, STAFF_ID } from '../../../../../tests/support/area-fixtures.ts';
import { inMemoryUseCases } from '../../../../../tests/support/in-memory-use-cases.ts';
import { memoryLogger } from '../../../../../tests/support/logger.ts';
import { createApp, PUBLIC_READ_LIMIT } from '../../../../app.ts';
import { RateLimitedError } from '../../../../shared/kernel/errors.ts';
import type { RateLimitRule } from '../../../../shared/kernel/rate-limit.ts';

const build = (limit = Number.POSITIVE_INFINITY) => {
  const hits: { rule: RateLimitRule; subject: string }[] = [];
  const memory = inMemoryUseCases();
  const app = createApp({
    env: { NODE_ENV: 'test', CORS_ORIGINS: [], TRUST_PROXY: false },
    logger: memoryLogger().logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
    useCases: memory.useCases,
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

describe('GET /v1/public/app-config', () => {
  it('answers exactly the app config', async () => {
    const res = await build().app.request('/v1/public/app-config');
    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual(
      appConfigSchema.parse({
        contact: {
          phone: '+9647500000100',
          whatsapp: '+9647500000101',
          email: 'hello.sample@example.com',
        },
        minSupportedVersion: { ios: '0.1.0', android: '0.1.0' },
        exchangeRate: { usdToIqd: 1_500, updatedAt: AT.toISOString() },
        cities: [
          {
            id: CITY_ID,
            name: { ckb: 'سلێمانی', ar: 'السليمانية', en: 'Slemani' },
            center: { lat: 35.5613, lng: 45.4329 },
            ...MAP_VIEW,
          },
        ],
        featureFlags: { mapSearch: true },
      }),
    );
  });

  it('counts each request against the client address', async () => {
    const { app, hits } = build(1);
    expect((await app.request('/v1/public/app-config')).status).toBe(200);
    const limited = await app.request('/v1/public/app-config');
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('30');
    expect(limited.headers.get('Cache-Control')).toBeNull();
    expect(hits.map(({ rule, subject }) => [rule, subject])).toEqual([
      [PUBLIC_READ_LIMIT, '203.0.113.7'],
      [PUBLIC_READ_LIMIT, '203.0.113.7'],
    ]);
  });

  it('says it is not ready, uncached, before the settings exist', async () => {
    const { app, memory } = build();
    memory.settings.stored = null;
    const res = await app.request('/v1/public/app-config');
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBeNull();
    expect(res.headers.get('ETag')).toBeNull();
  });
});

describe('staff settings routes', () => {
  it('needs a signed-in staff member', async () => {
    const { app } = build();
    expect((await app.request('/v1/staff/settings')).status).toBe(401);
    const res = await app.request('/v1/staff/settings', { headers: { 'X-Test-Staff': 'owner' } });
    expect(res.status).toBe(200);
    expect(staffSettingsSchema.parse(await res.json())).toMatchObject({
      usdToIqdUpdatedBy: STAFF_ID,
      version: 1,
    });
  });
});
