import { areaSchema, staffAreaSchema } from '@uplink/contracts';
import { areas, auditLog, listings, submissions } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  CITY_ID,
  GOVERNORATE_ID,
  NEIGHBOURHOOD_ID,
  newNeighbourhood,
} from '../support/area-fixtures.ts';
import { errorOf, OWNER, routeDatabase, VIEWER } from '../support/route-database.ts';

const { db, close, send } = await routeDatabase('area_routes');
afterAll(close);

const auditFor = (entityId: string) =>
  db.select().from(auditLog).where(eq(auditLog.entityId, entityId));
const countAreas = async () => (await db.select({ id: areas.id }).from(areas)).length;
const create = async (area = newNeighbourhood()) =>
  staffAreaSchema.parse(await (await send('POST', '/v1/staff/areas', 'owner', { area })).json());

describe('staff area routes on PostgreSQL', () => {
  it('lists areas for any staff role, and nothing without sign-in', async () => {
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
    const created = await create();
    const [row] = await db.select().from(areas).where(eq(areas.id, created.id));
    expect(row?.searchText).toBe('بهختیاری بختیاری bakhtiyari');
    const [entry] = await auditFor(created.id);
    expect(entry).toMatchObject({ actorId: OWNER.id, action: 'area.create', ip: '203.0.113.7' });
  });

  it('refuses writes from a viewer, and writes nothing', async () => {
    const before = await countAreas();
    const res = await send('POST', '/v1/staff/areas', 'viewer', { area: newNeighbourhood() });
    expect(res.status).toBe(403);
    expect((await errorOf(res)).code).toBe('FORBIDDEN');
    expect(await countAreas()).toBe(before);
    expect(await db.select().from(auditLog).where(eq(auditLog.actorId, VIEWER.id))).toEqual([]);
  });

  it('refuses a body that breaks the contract', async () => {
    const area = { ...newNeighbourhood(), name: { en: 'No Kurdish name' } };
    const res = await send('POST', '/v1/staff/areas', 'owner', { area });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('VALIDATION_FAILED');
    const noVersion = await send('PUT', `/v1/staff/areas/${NEIGHBOURHOOD_ID}`, 'owner', {
      area: newNeighbourhood(),
    });
    expect(noVersion.status).toBe(400);
  });

  it('refuses an area that breaks a rule', async () => {
    const area = { ...newNeighbourhood(), parentId: GOVERNORATE_ID };
    const res = await send('POST', '/v1/staff/areas', 'owner', { area });
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { rule: 'parent_kind' },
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
    expect((await errorOf(again)).code).toBe('VERSION_CONFLICT');
    const unknown = '/v1/staff/areas/00000000-0000-7000-8000-00000000dead';
    expect((await send('PUT', unknown, 'owner', body)).status).toBe(404);
  });

  it('keeps the kind of an area that an owner submission uses', async () => {
    const town = { ...newNeighbourhood(), kind: 'city' as const, parentId: GOVERNORATE_ID };
    const created = await create({ ...town, name: { ckb: 'شارۆچکە' } });
    await db.insert(submissions).values({
      reference: 'SUB-9001',
      ownerName: 'Sample Owner',
      ownerPhone: '+9647500000150',
      areaId: created.id,
      propertyType: 'house',
      deal: 'sale',
      locale: 'ckb',
      consentAt: new Date(),
      installId: 'sample-install',
      isSample: true,
    });
    const area = { ...town, kind: 'neighborhood' as const, parentId: CITY_ID };
    const res = await send('PUT', `/v1/staff/areas/${created.id}`, 'owner', { version: 1, area });
    expect(res.status).toBe(422);
    expect((await errorOf(res)).details).toEqual({ rule: 'kind_locked' });
  });

  it('keeps a neighbourhood that a house uses in its city', async () => {
    const town = { ...newNeighbourhood(), kind: 'city' as const, parentId: GOVERNORATE_ID };
    const otherCity = await create({ ...town, name: { ckb: 'چەمچەماڵ' } });
    const used = await create({ ...newNeighbourhood(), name: { ckb: 'گەڕەکی نوێ' } });
    await db.insert(listings).values({
      code: 'UPL-9001',
      propertyType: 'house',
      deal: 'sale',
      currency: 'USD',
      titleI18n: { ckb: 'خانووی نموونە' },
      areaId: used.id,
      createdBy: OWNER.id,
      isSample: true,
    });
    const area = { ...newNeighbourhood(), name: used.name, parentId: otherCity.id };
    const res = await send('PUT', `/v1/staff/areas/${used.id}`, 'owner', { version: 1, area });
    expect(res.status).toBe(422);
    expect((await errorOf(res)).details).toEqual({ rule: 'parent_locked' });
    const [stored] = await db.select().from(areas).where(eq(areas.id, used.id));
    expect(stored?.parentId).toBe(CITY_ID);
  });

  it('archives a neighbourhood but not a city on offer', async () => {
    const created = await create();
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

describe('GET /v1/public/areas on PostgreSQL', () => {
  it('shows only the public fields of active areas of a city on offer', async () => {
    const res = await send('GET', `/v1/public/areas?cityId=${CITY_ID}&locale=ckb`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as object[];
    for (const area of body) {
      expect(Object.keys(area).sort()).toEqual(['centroid', 'id', 'kind', 'name', 'parentId']);
    }
    expect(JSON.stringify(body)).not.toContain('Bakhtiyari');
    expect((await send('GET', `/v1/public/areas?cityId=${NEIGHBOURHOOD_ID}`)).status).toBe(404);
    expect((await send('GET', '/v1/public/areas')).status).toBe(400);
  });
});
