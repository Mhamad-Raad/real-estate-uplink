import { appConfigSchema, staffAreaSchema, staffSettingsSchema } from '@uplink/contracts';
import { auditLog, settings } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  AT,
  city,
  CITY_ID,
  GOVERNORATE_ID,
  NEIGHBOURHOOD_ID,
  settingsValues,
} from '../support/area-fixtures.ts';
import { errorOf, OWNER, routeDatabase } from '../support/route-database.ts';

const { db, close, send, app } = await routeDatabase('settings_routes');
afterAll(close);

const current = async () =>
  staffSettingsSchema.parse(await (await send('GET', '/v1/staff/settings', 'owner')).json());
const update = (version: number, change: object = {}) => ({
  ...settingsValues(),
  ...change,
  version,
});

describe('settings routes on PostgreSQL', () => {
  it('saves a new exchange rate with who and when, once per version', async () => {
    const before = await current();
    const body = update(before.version, { usdToIqd: 1_480 });
    const res = await send('PUT', '/v1/staff/settings', 'owner', body);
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
    const stale = await send('PUT', '/v1/staff/settings', 'owner', { ...body, usdToIqd: 1_490 });
    expect(stale.status).toBe(409);
    const entries = await db.select().from(auditLog).where(eq(auditLog.entityId, 'app'));
    expect(entries.map(({ action }) => action)).toEqual(['settings.update']);
  });

  it('refuses a phone not in E.164, a viewer, and a city that is not ready', async () => {
    const contact = { ...settingsValues().contact, whatsapp: '0750 000 0101' };
    const badPhone = await send('PUT', '/v1/staff/settings', 'owner', update(1, { contact }));
    expect(badPhone.status).toBe(400);
    expect((await send('PUT', '/v1/staff/settings', 'viewer', update(1))).status).toBe(403);
    const { version } = await current();
    const cityIds = [CITY_ID, NEIGHBOURHOOD_ID];
    const notReady = await send('PUT', '/v1/staff/settings', 'owner', update(version, { cityIds }));
    expect(notReady.status).toBe(422);
    expect((await errorOf(notReady)).details).toEqual({ rule: 'city_not_ready' });
  });

  it('saves only one of two saves made on the same version at once', async () => {
    const { version, usdToIqd } = await current();
    const results = await Promise.all(
      [1_470, 1_460].map((rate) =>
        send('PUT', '/v1/staff/settings', 'owner', update(version, { usdToIqd: rate })),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const after = await current();
    expect(after.version).toBe(version + 1);
    expect(after.usdToIqd).not.toBe(usdToIqd);
  });

  it('lets only one win when a city is offered and archived at once', async () => {
    const town = {
      parentId: GOVERNORATE_ID,
      kind: 'city',
      name: { ckb: 'هەڵەبجە' },
      aliases: [],
      centroid: { lat: 35.18, lng: 45.98 },
      mapView: { zoom: 12, bounds: { west: 45.9, south: 35.1, east: 46.1, north: 35.3 } },
    };
    const created = staffAreaSchema.parse(
      await (await send('POST', '/v1/staff/areas', 'owner', { area: town })).json(),
    );
    const { version } = await current();
    const [offer, archive] = await Promise.all([
      send(
        'PUT',
        '/v1/staff/settings',
        'owner',
        update(version, { cityIds: [CITY_ID, created.id] }),
      ),
      send('POST', `/v1/staff/areas/${created.id}/archive`, 'owner', {
        version: 1,
        archived: true,
      }),
    ]);
    expect([offer.status, archive.status].sort()).toEqual([200, 422]);
    const { cityIds } = await current();
    const area = staffAreaSchema
      .array()
      .parse(await (await send('GET', '/v1/staff/areas', 'owner')).json())
      .find(({ id }) => id === created.id);
    expect(cityIds.includes(created.id)).toBe(area?.archivedAt === null);
  });
});

describe('GET /v1/public/app-config on PostgreSQL', () => {
  it('is exactly the app config, with nothing staff keep', async () => {
    const res = await send('GET', '/v1/public/app-config');
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    const config = appConfigSchema.parse(body);
    expect(Object.keys(config).sort()).toEqual([
      'cities',
      'contact',
      'exchangeRate',
      'featureFlags',
      'minSupportedVersion',
    ]);
    expect(config.cities[0]).toEqual({
      id: CITY_ID,
      name: city().name,
      center: city().centroid,
      ...city().mapView,
    });
    const text = JSON.stringify(body);
    for (const hidden of [
      OWNER.id,
      'version',
      'updatedBy',
      'aliases',
      'archivedAt',
      'Sulaymaniyah',
    ]) {
      expect(text).not.toContain(hidden);
    }
  });

  it('can be cached, and answers 304 to the same ETag', async () => {
    const first = await send('GET', '/v1/public/app-config');
    const tag = first.headers.get('ETag') ?? '';
    expect(tag).toMatch(/^"[0-9a-f]+"$/);
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=60');
    const again = await app.request('/v1/public/app-config', { headers: { 'If-None-Match': tag } });
    expect(again.status).toBe(304);
    expect(again.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(await again.text()).toBe('');
  });
});
