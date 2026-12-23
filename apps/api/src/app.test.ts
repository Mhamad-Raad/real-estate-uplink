import { describe, expect, it } from 'vitest';
import { inMemoryUseCases } from '../tests/support/in-memory-use-cases.ts';
import { memoryLogger } from '../tests/support/logger.ts';
import { createApp, type AppDependencies } from './app.ts';
import type { Readiness } from './modules/health/application/check-readiness.ts';
import { apiErrorSchema } from '@uplink/contracts';

const READY: Readiness = { ready: true, components: [{ component: 'database', ok: true }] };

const build = (overrides: Partial<AppDependencies> = {}) => {
  const log = memoryLogger();
  const app = createApp({
    env: {
      NODE_ENV: 'test',
      RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
      RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
      CORS_ORIGINS: ['https://admin.example.com'],
      TRUST_PROXY: false,
    },
    logger: log.logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve(READY),
    useCases: inMemoryUseCases().useCases,
    rateLimiter: () => Promise.resolve(),
    resolveActor: () => Promise.resolve(null),
    ...overrides,
  });
  return { app, lines: log.lines };
};

describe('health routes', () => {
  it('says the process is alive', async () => {
    const res = await build().app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers 503 without the reason when a component is down', async () => {
    const { app, lines } = build({
      checkReadiness: () =>
        Promise.resolve({
          ready: false,
          components: [
            {
              component: 'database',
              ok: false,
              error: { type: 'Error', message: 'password authentication failed' },
            },
          ],
        }),
    });
    const res = await app.request('/ready');
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      status: 'not_ready',
      components: [{ component: 'database', ok: false }],
    });
    expect(text).not.toContain('password');
    expect(lines).toContainEqual(expect.objectContaining({ level: 'error', message: 'not ready' }));
  });
});

describe('request context', () => {
  it('keeps a valid incoming request id and returns it', async () => {
    const res = await build().app.request('/health', { headers: { 'X-Request-Id': 'abc-123' } });
    expect(res.headers.get('X-Request-Id')).toBe('abc-123');
  });

  it('replaces a request id that is too long or has odd characters', async () => {
    const { app } = build();
    for (const bad of ['a'.repeat(65), 'bad id', '<script>']) {
      const res = await app.request('/health', { headers: { 'X-Request-Id': bad } });
      expect(res.headers.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('logs one line per request with the route pattern and no address', async () => {
    const { app, lines } = build();
    await app.request('/health?phone=07501234567');
    const done = lines.filter((line) => line.message === 'request done');
    expect(done).toHaveLength(1);
    expect(done[0]?.fields).toMatchObject({ method: 'GET', route: '/health', status: 200 });
    expect(JSON.stringify(lines)).not.toContain('0750');
    expect(JSON.stringify(lines)).not.toContain('203.0.113.7');
  });

  it('sets the security headers', async () => {
    const res = await build().app.request('/health');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=');
  });
});

describe('errors', () => {
  it('answers an unknown route in the one error format', async () => {
    const res = await build().app.request('/v1/nothing', { headers: { 'X-Request-Id': 'r-1' } });
    expect(res.status).toBe(404);
    expect(res.headers.get('X-Request-Id')).toBe('r-1');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const body = apiErrorSchema.parse(await res.json());
    expect(body.error).toEqual({ code: 'NOT_FOUND', message: 'No such route', requestId: 'r-1' });
  });

  it('refuses a body over the limit', async () => {
    const res = await build().app.request('/v1/nothing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(70 * 1024) }),
    });
    expect(res.status).toBe(413);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('CORS', () => {
  it('allows our web origins only', async () => {
    const { app } = build();
    const ours = await app.request('/v1/docs', {
      headers: { Origin: 'https://admin.example.com' },
    });
    expect(ours.headers.get('Access-Control-Allow-Origin')).toBe('https://admin.example.com');
    expect(ours.headers.get('Access-Control-Expose-Headers')).toBe(
      'X-Request-Id,Retry-After,Idempotent-Replayed',
    );
    const other = await app.request('/v1/docs', { headers: { Origin: 'https://evil.example' } });
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('API docs', () => {
  it('serves the OpenAPI 3.1 document outside production', async () => {
    const res = await build().app.request('/v1/docs');
    expect(res.status).toBe(200);
    const doc = (await res.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/ready']));
  });

  it('lists the areas and settings routes with their refusals', async () => {
    const res = await build().app.request('/v1/docs');
    const doc = (await res.json()) as {
      paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
    };
    const statuses = (path: string, method: string) =>
      Object.keys(doc.paths[path]?.[method]?.responses ?? {});
    expect(statuses('/v1/public/app-config', 'get')).toEqual(['200', '429', '503']);
    expect(statuses('/v1/public/areas', 'get')).toEqual(expect.arrayContaining(['400', '404']));
    expect(statuses('/v1/staff/areas/{id}', 'put')).toEqual(
      expect.arrayContaining(['400', '401', '403', '404', '409', '422']),
    );
    expect(statuses('/v1/staff/settings', 'put')).toEqual(
      expect.arrayContaining(['400', '409', '422']),
    );
  });

  it('is hidden in production until staff sign-in exists', async () => {
    const { app } = build({
      env: {
        NODE_ENV: 'production',
        CORS_ORIGINS: [],
        TRUST_PROXY: true,
        RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
        RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
      },
    });
    const res = await app.request('/v1/docs');
    expect(res.status).toBe(404);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe('NOT_FOUND');
  });
});

describe('request bodies', () => {
  it('refuses a write that does not send JSON', async () => {
    const { app } = build();
    for (const headers of [
      {},
      { 'Content-Type': 'text/plain' },
      { 'Content-Type': 'application/jsonp' },
    ]) {
      const res = await app.request('/v1/nothing', { method: 'POST', headers, body: 'phone=1' });
      expect(res.status).toBe(415);
      expect(apiErrorSchema.parse(await res.json()).error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    }
  });

  it('lets JSON writes and reads through', async () => {
    const { app } = build();
    const json = await app.request('/v1/nothing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: '{}',
    });
    expect(json.status).toBe(404);
    expect((await app.request('/v1/docs')).status).toBe(200);
  });
});
