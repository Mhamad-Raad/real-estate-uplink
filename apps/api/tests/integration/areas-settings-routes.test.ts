import {
  appConfigSchema,
  areaSchema,
  staffAreaSchema,
  staffSettingsSchema,
} from '@uplink/contracts';
import { areas, auditLog, settings, staff } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import type { Actor } from '../../src/shared/kernel/permissions/index.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import {
  AT,
  city,
  CITY_ID,
  governorate,
  NEIGHBOURHOOD_ID,
  neighbourhood,
  newNeighbourhood,
  settingsValues,
} from '../support/area-fixtures.ts';
import { memoryLogger } from '../support/logger.ts';

const OWNER: Actor = { id: '00000000-0000-7000-8000-0000000001f1', role: 'owner' };
const VIEWER: Actor = { id: '00000000-0000-7000-8000-0000000001f2', role: 'viewer' };
const ACTORS = new Map([
  ['owner', OWNER],
  ['viewer', VIEWER],
]);

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 4 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const app = createApp({
  env: { NODE_ENV: 'test', CORS_ORIGINS: [], TRUST_PROXY: false },
  logger: memoryLogger().logger,
  socketAddress: () => '203.0.113.7',
  checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
  useCases: createUseCases(db, { now: () => new Date() }),
  rateLimiter: () => Promise.resolve(),
  resolveActor: (c) => Promise.resolve(ACTORS.get(c.req.header('X-Test-Staff') ?? '') ?? null),
});

const areaRow = (area: ReturnType<typeof city>) => ({
  id: area.id,
  parentId: area.parentId,
  kind: area.kind,
  nameI18n: area.name,
  aliases: [...area.aliases],
  centroid: area.centroid,
  mapView: area.mapView,
});

beforeAll(async () => {
  await db.insert(staff).values(
    [OWNER, VIEWER].map(({ id, role }) => ({
      id,
      role,
      name: `Sample ${role}`,
      email: `${role}.areas@example.com`,
      isSample: true,
    })),
  );
  await db.insert(areas).values([governorate(), city(), neighbourhood()].map(areaRow));
  const values = settingsValues();
  const stamp = { version: 1, updatedAt: AT, updatedBy: OWNER.id };
  await db.insert(settings).values([
    { key: 'contact', value: values.contact, ...stamp },
    { key: 'minSupportedVersion', value: values.minSupportedVersion, ...stamp },
    { key: 'exchangeRate', value: { usdToIqd: values.usdToIqd }, ...stamp },
    { key: 'featureFlags', value: values.featureFlags, ...stamp },
    { key: 'cities', value: values.cityIds, ...stamp },
  ]);
});

const send = (method: string, path: string, as?: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      ...(as === undefined ? {} : { 'X-Test-Staff': as }),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const errorCode = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;
const auditFor = (entityId: string) =>
  db.select().from(auditLog).where(eq(auditLog.entityId, entityId));

describe('staff area routes on PostgreSQL', () => {
  it('lists areas for any dashboard role, and nothing without sign-in', async () => {
    const res = await send('GET', `/v1/staff/areas?cityId=${CITY_ID}`, 'viewer');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    const listed = staffAreaSchema.array().parse(await res.json());
    expect(listed.map(({ id }) => id)).toEqual([CITY_ID, NEIGHBOURHOOD_ID]);
    const anonymous = await send('GET', '/v1/staff/areas');
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('adds an area with its search text, and audits it in the same transaction', async () => {
    const res = await send('POST', '/v1/staff/areas', 'owner', { area: newNeighbourhood() });
    expect(res.status).toBe(201);
    const created = staffAreaSchema.parse(await res.json());
    const [row] = await db.select().from(areas).where(eq(areas.id, created.id));
    expect(row?.searchText).toBe('بهختیاری بختیاری bakhtiyari');
    const [entry] = await auditFor(created.id);
    expect(entry).toMatchObject({ actorId: OWNER.id, action: 'area.create', ip: '203.0.113.7' });
  });

  it('refuses writes from a viewer, and writes nothing', async () => {
    const res = await send('POST', '/v1/staff/areas', 'viewer', { area: newNeighbourhood() });
    expect(res.status).toBe(403);
    expect(await errorCode(res)).toBe('FORBIDDEN');
    expect(await db.select().from(auditLog).where(eq(auditLog.actorId, VIEWER.id))).toEqual([]);
  });

  it('refuses a body that breaks the contract', async () => {
    const area = { ...newNeighbourhood(), name: { en: 'No Kurdish name' } };
    const res = await send('POST', '/v1/staff/areas', 'owner', { area });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION_FAILED');
    const noVersion = await send('PUT', `/v1/staff/areas/${NEIGHBOURHOOD_ID}`, 'owner', {
      area: newNeighbourhood(),
    });
    expect(noVersion.status).toBe(400);
  });

  it('refuses an area that breaks a rule', async () => {
    const area = { ...newNeighbourhood(), parentId: governorate().id };
    const res = await send('POST', '/v1/staff/areas', 'owner', { area });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      error: { code: 'VALIDATION_FAILED', details: { rule: 'parent_kind' } },
    });
  });

  it('saves a change once and refuses the same old version again', async () => {
    const body = { version: 1, area: { ...newNeighbourhood(), name: { ckb: 'سەرچناری نوێ' } } };
    const path = `/v1/staff/areas/${NEIGHBOURHOOD_ID}`;
    const first = await send('PUT', path, 'owner', body);
    expect(first.status).toBe(200);
    expect(staffAreaSchema.parse(await first.json()).version).toBe(2);
    const again = await send('PUT', path, 'owner', body);
    expect(again.status).toBe(409);
    expect(await errorCode(again)).toBe('VERSION_CONFLICT');
    const missing = await send(
      'PUT',
      '/v1/staff/areas/00000000-0000-7000-8000-00000000dead',
      'owner',
      body,
    );
    expect(missing.status).toBe(404);
  });

  it('archives a neighbourhood but not a city on offer', async () => {
    const created = staffAreaSchema.parse(
      await (await send('POST', '/v1/staff/areas', 'owner', { area: newNeighbourhood() })).json(),
    );
    const path = `/v1/staff/areas/${created.id}/archive`;
    const res = await send('POST', path, 'owner', { version: 1, archived: true });
    expect(res.status).toBe(200);
    expect(staffAreaSchema.parse(await res.json()).archivedAt).not.toBeNull();
    const cityRes = await send('POST', `/v1/staff/areas/${CITY_ID}/archive`, 'owner', {
      version: 1,
      archived: true,
    });
    expect(cityRes.status).toBe(422);
    const shown = areaSchema
      .array()
      .parse(await (await send('GET', `/v1/public/areas?cityId=${CITY_ID}`)).json());
    expect(shown.some(({ id }) => id === created.id)).toBe(false);
  });
});

describe('settings routes on PostgreSQL', () => {
  const update = (version: number, change: object = {}) => ({
    ...settingsValues(),
    version,
    ...change,
  });

  it('saves a new exchange rate with who and when, once per version', async () => {
    const before = staffSettingsSchema.parse(
      await (await send('GET', '/v1/staff/settings', 'viewer')).json(),
    );
    const res = await send(
      'PUT',
      '/v1/staff/settings',
      'owner',
      update(before.version, { usdToIqd: 1_480 }),
    );
    expect(res.status).toBe(200);
    const saved = staffSettingsSchema.parse(await res.json());
    expect(saved).toMatchObject({
      usdToIqd: 1_480,
      usdToIqdUpdatedBy: OWNER.id,
      version: before.version + 1,
    });
    expect(Date.parse(saved.usdToIqdUpdatedAt)).toBeGreaterThan(AT.getTime());
    const [rate] = await db.select().from(settings).where(eq(settings.key, 'exchangeRate'));
    expect(rate?.value).toEqual({ usdToIqd: 1_480 });
    const [contact] = await db.select().from(settings).where(eq(settings.key, 'contact'));
    expect(contact?.updatedAt).toEqual(AT);
    const stale = await send(
      'PUT',
      '/v1/staff/settings',
      'owner',
      update(before.version, { usdToIqd: 1_490 }),
    );
    expect(stale.status).toBe(409);
    const entries = await auditFor('app');
    expect(entries.map(({ action }) => action)).toEqual(['settings.update']);
  });

  it('refuses a phone not in E.164, a viewer, and a city that is not ready', async () => {
    const contact = { ...settingsValues().contact, whatsapp: '0750 000 0101' };
    expect((await send('PUT', '/v1/staff/settings', 'owner', update(1, { contact }))).status).toBe(
      400,
    );
    expect((await send('PUT', '/v1/staff/settings', 'viewer', update(1))).status).toBe(403);
    const { version } = staffSettingsSchema.parse(
      await (await send('GET', '/v1/staff/settings', 'owner')).json(),
    );
    const notReady = await send(
      'PUT',
      '/v1/staff/settings',
      'owner',
      update(version, { cityIds: [CITY_ID, NEIGHBOURHOOD_ID] }),
    );
    expect(notReady.status).toBe(422);
    expect(await notReady.json()).toMatchObject({ error: { details: { rule: 'city_not_ready' } } });
  });
});

describe('GET /v1/public/app-config on PostgreSQL', () => {
  it('is exactly the app config, with nothing staff keep', async () => {
    const res = await send('GET', '/v1/public/app-config');
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    const config = appConfigSchema.parse(body);
    expect(Object.keys(body as object).sort()).toEqual([
      'cities',
      'contact',
      'exchangeRate',
      'featureFlags',
      'minSupportedVersion',
    ]);
    expect(config.cities).toEqual([
      {
        id: CITY_ID,
        name: city().name,
        center: city().centroid,
        zoom: 12,
        bounds: city().mapView?.bounds,
      },
    ]);
    const text = JSON.stringify(body);
    for (const hidden of [
      OWNER.id,
      'version',
      'updatedBy',
      'aliases',
      'searchText',
      'archivedAt',
      'Sulaymaniyah',
    ]) {
      expect(text).not.toContain(hidden);
    }
  });

  it('can be cached, and answers 304 to the same ETag', async () => {
    const first = await send('GET', '/v1/public/app-config');
    const tag = first.headers.get('ETag');
    expect(tag).toMatch(/^"[0-9a-f]+"$/);
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=60');
    const again = await app.request('/v1/public/app-config', {
      headers: { 'If-None-Match': tag ?? '' },
    });
    expect(again.status).toBe(304);
    expect(again.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(await again.text()).toBe('');
  });
});

describe('GET /v1/public/areas on PostgreSQL', () => {
  it('shows only the public fields of active areas', async () => {
    const res = await send('GET', `/v1/public/areas?cityId=${CITY_ID}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as object[];
    for (const area of body)
      expect(Object.keys(area).sort()).toEqual(['centroid', 'id', 'kind', 'name', 'parentId']);
    expect(JSON.stringify(body)).not.toContain('Bakhtiyari');
    expect((await send('GET', `/v1/public/areas?cityId=${NEIGHBOURHOOD_ID}`)).status).toBe(404);
    expect((await send('GET', '/v1/public/areas')).status).toBe(400);
  });
});
