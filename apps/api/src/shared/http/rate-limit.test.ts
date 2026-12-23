import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { apiErrorSchema } from '@uplink/contracts';
import { createRateLimiter, type RateLimitStore } from '../kernel/rate-limit.ts';
import { handleError } from './error-handler.ts';
import { byClientIp, rateLimit } from './rate-limit.ts';
import { requestContext } from './request-context.ts';
import { createRouter } from './router.ts';

const counting = (): RateLimitStore => {
  const counts = new Map<string, number>();
  return {
    hit: (key) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return Promise.resolve(counts.get(key) ?? 0);
    },
  };
};

const appFor = (address: () => string | undefined) => {
  const limiter = createRateLimiter(counting(), { now: () => new Date('2026-12-22T10:00:30Z') });
  const app = createRouter();
  app.use(
    requestContext({
      logger: memoryLogger().logger,
      proxyHops: 0,
      socketAddress: address,
    }),
  );
  app.onError(handleError);
  app.post(
    '/v1/public/callbacks',
    rateLimit(limiter, { name: 'callbacks', limit: 1, windowSeconds: 60 }, byClientIp),
    (c) => c.json({ ok: true }, 201),
  );
  return app;
};

describe('rate limit middleware', () => {
  it('answers 429 with Retry-After once a client is over the limit', async () => {
    const app = appFor(() => '203.0.113.7');
    expect((await app.request('/v1/public/callbacks', { method: 'POST' })).status).toBe(201);
    const refused = await app.request('/v1/public/callbacks', { method: 'POST' });
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Retry-After')).toBe('30');
    expect(apiErrorSchema.parse(await refused.json()).error.code).toBe('RATE_LIMITED');
  });

  it('keeps clients apart', async () => {
    let address = '203.0.113.7';
    const app = appFor(() => address);
    await app.request('/v1/public/callbacks', { method: 'POST' });
    address = '203.0.113.8';
    expect((await app.request('/v1/public/callbacks', { method: 'POST' })).status).toBe(201);
  });

  it('counts one IPv6 /64 as one client, and a mapped IPv4 address as that address', async () => {
    let address = '2001:db8:1:2::10';
    const app = appFor(() => address);
    await app.request('/v1/public/callbacks', { method: 'POST' });
    address = '2001:db8:1:2:ffff::99';
    expect((await app.request('/v1/public/callbacks', { method: 'POST' })).status).toBe(429);
    address = '203.0.113.9';
    await app.request('/v1/public/callbacks', { method: 'POST' });
    address = '::ffff:203.0.113.9';
    expect((await app.request('/v1/public/callbacks', { method: 'POST' })).status).toBe(429);
  });

  it('puts clients with no known address in one shared bucket', async () => {
    const app = appFor(() => undefined);
    await app.request('/v1/public/callbacks', { method: 'POST' });
    expect((await app.request('/v1/public/callbacks', { method: 'POST' })).status).toBe(429);
  });
});
