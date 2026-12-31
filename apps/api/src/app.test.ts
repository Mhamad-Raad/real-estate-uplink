import { describe, expect, it } from 'vitest';
import { inMemoryApp, TEST_LIMITS } from '../tests/support/in-memory-app.ts';
import { inMemoryAuth } from '../tests/support/in-memory-auth-app.ts';
import { testDevices } from '../tests/support/in-memory-auth.ts';
import { inMemoryUseCases } from '../tests/support/in-memory-use-cases.ts';
import { memoryLogger } from '../tests/support/logger.ts';
import { createApp, type AppDependencies } from './app.ts';
import { RateLimitedError } from './shared/kernel/errors.ts';
import type { Readiness } from './modules/health/application/check-readiness.ts';
import { apiErrorSchema } from '@uplink/contracts';

const READY: Readiness = { ready: true, components: [{ component: 'database', ok: true }] };

const build = (overrides: Partial<AppDependencies> = {}) => {
  const log = memoryLogger();
  const auth = inMemoryAuth();
  const app = createApp({
    env: {
      NODE_ENV: 'test',
      CORS_ORIGINS: ['https://www.example.com'],
      TRUST_PROXY: 0,
      DASHBOARD_ORIGIN: 'https://admin.example.com',
      ...TEST_LIMITS,
      MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
    },
    logger: log.logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve(READY),
    useCases: inMemoryUseCases().useCases,
    auth: auth.useCases,
    rateLimiter: auth.limiter,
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
  it('lets our web origins read public routes, without cookies', async () => {
    const { app } = build();
    const ours = await app.request('/v1/public/app-config', {
      headers: { Origin: 'https://www.example.com' },
    });
    expect(ours.headers.get('Access-Control-Allow-Origin')).toBe('https://www.example.com');
    expect(ours.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    expect(ours.headers.get('Access-Control-Expose-Headers')).toBe(
      'X-Request-Id,Retry-After,Idempotent-Replayed',
    );
    const other = await app.request('/v1/public/app-config', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('gives staff routes no CORS at all: the dashboard serves them under its own host', async () => {
    const { app } = build();
    for (const path of ['/v1/docs', '/v1/staff/areas']) {
      for (const origin of ['https://admin.example.com', 'https://www.example.com']) {
        const res = await app.request(path, { headers: { Origin: origin } });
        expect(res.headers.get('Access-Control-Allow-Origin'), `${path} ${origin}`).toBeNull();
        const preflight = await app.request(path, {
          method: 'OPTIONS',
          headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
        });
        expect(preflight.headers.get('Access-Control-Allow-Origin')).toBeNull();
        expect(preflight.headers.get('Access-Control-Allow-Credentials')).toBeNull();
      }
    }
  });
});

describe('GET /health/backups', () => {
  it('says that backups are fine, or that something is wrong but never what', async () => {
    const { app, memory } = inMemoryApp();
    const fine = await app.request('/health/backups');
    expect(fine.status).toBe(200);
    expect(await fine.json()).toEqual({ status: 'ok' });
    expect(fine.headers.get('Cache-Control')).toBe('no-store');
    memory.backups.health = { ok: false, problems: ['late', 'changesNotSaved'] };
    const wrong = await app.request('/health/backups');
    expect(wrong.status).toBe(503);
    expect(await wrong.json()).toEqual({ status: 'problem' });
  });

  it('logs a problem when it starts, not on every request', async () => {
    const memory = inMemoryUseCases();
    const { app, lines } = build({ useCases: memory.useCases });
    memory.backups.health = { ok: false, problems: ['late'] };
    for (let count = 0; count < 5; count += 1) await app.request('/health/backups');
    expect(lines.filter((line) => line.message === 'backup problem')).toHaveLength(1);
  });
});

describe('API docs', () => {
  it('lists every route the app answers, but itself', async () => {
    const { app } = build();
    const doc = (await (await app.request('/v1/docs')).json()) as { paths: Record<string, object> };
    const listed = Object.entries(doc.paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
    );
    const answered = app.routes
      .filter((route) => route.method !== 'ALL')
      .map((route) => `${route.method} ${route.path.replace(/:(\w+)/g, '{$1}')}`);
    const undocumented = answered.filter((route) => !listed.includes(route));
    expect([...new Set(undocumented)]).toEqual(['GET /v1/docs']);
  });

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

  it('needs a staff session in production', async () => {
    const { app } = build({
      env: {
        NODE_ENV: 'production',
        CORS_ORIGINS: [],
        TRUST_PROXY: 1,
        DASHBOARD_ORIGIN: 'https://admin.example.com',
        ...TEST_LIMITS,
        MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
      },
    });
    const res = await app.request('/v1/docs');
    expect(res.status).toBe(401);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('lists the staff sign-in routes', async () => {
    const doc = (await (await build().app.request('/v1/docs')).json()) as {
      paths: Record<string, unknown>;
    };
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining(['/v1/staff/auth/sign-in', '/v1/staff/team/{id}']),
    );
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

describe('client address', () => {
  const production = {
    NODE_ENV: 'production' as const,
    CORS_ORIGINS: [],
    TRUST_PROXY: 1,
    DASHBOARD_ORIGIN: 'https://admin.example.com',
    ...TEST_LIMITS,
    MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
  };
  const signIn = (app: ReturnType<typeof build>['app'], headers: Record<string, string> = {}) =>
    app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://admin.example.com',
        ...headers,
      },
      body: JSON.stringify({ email: 'a@example.com', password: 'secret-password' }),
    });

  it('refuses a sign-in write when the proxy sent no address, and warns once', async () => {
    const { app, lines } = build({ env: production });
    for (const attempt of [1, 2]) {
      const res = await signIn(app);
      expect(res.status, `attempt ${String(attempt)}`).toBe(503);
      expect(apiErrorSchema.parse(await res.json()).error.code).toBe('CLIENT_ADDRESS_UNKNOWN');
    }
    const warnings = lines.filter((line) => line.message.startsWith('staff request without'));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.level).toBe('warn');
  });

  it('lets the write through once the proxy names the client', async () => {
    const { app, lines } = build({ env: production });
    const res = await signIn(app, { 'X-Forwarded-For': '198.51.100.4' });
    expect(res.status).not.toBe(503);
    expect(lines.some((line) => line.message.startsWith('staff request without'))).toBe(false);
  });
});

describe('the rough cap on sign-in writes per address', () => {
  const full = () => Promise.reject(new RateLimitedError(30));
  const signIn = (app: ReturnType<typeof build>['app'], cookie?: string) =>
    app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://admin.example.com',
        ...(cookie === undefined ? {} : { Cookie: cookie }),
      },
      body: JSON.stringify({ email: 'a@example.com', password: 'secret-password' }),
    });

  it('stops a browser without a signed device cookie once the address is full', async () => {
    const { app } = build({ rateLimiter: full });
    expect((await signIn(app)).status).toBe(429);
    expect((await signIn(app, 'uplink.known_device=staff-1.forged.0.bad')).status).toBe(429);
  });

  it("lets the member's own browser through; its own limits still apply in the use case", async () => {
    const { app } = build({ rateLimiter: full });
    const [write = ''] = testDevices().remember({ id: 'staff-1', deviceEpoch: 0 });
    const res = await signIn(app, write.split(';', 1)[0]);
    expect(res.status).not.toBe(429);
  });
});
