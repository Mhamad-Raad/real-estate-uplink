import { pageSchema, priceHistoryPageSchema, staffListingSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { inMemoryApp, TEST_STAFF_IDS } from '../../../../../tests/support/in-memory-app.ts';
import { listingWrite, savedListing } from '../../../../../tests/support/listing-fixtures.ts';
import type { StaffRole } from '../../../../shared/kernel/permissions/index.ts';

const LIST = '/v1/staff/listings';
const KEY = 'route-test-create-key-01';

const world = (limit?: number) => {
  const { app, memory, hits } = inMemoryApp(limit);
  const by = { createdBy: TEST_STAFF_IDS.agent, updatedBy: TEST_STAFF_IDS.agent };
  const house = memory.listingStore.seed(savedListing(by));
  const assigned = memory.listingStore.seed(
    savedListing({
      ...by,
      id: '00000000-0000-7000-8000-000000000102',
      code: 'UPL-0102',
      photographerId: TEST_STAFF_IDS.photographer,
    }),
  );
  const send = (
    method: string,
    path: string,
    role: StaffRole | null,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    app.request(path, {
      method,
      headers: {
        ...(role !== null && { 'X-Test-Staff': role }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        Origin: 'http://localhost:3000',
        ...headers,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  return { send, house, assigned, memory, hits };
};

type ErrorBody = { error: { code: string; details?: Record<string, unknown> } };
const errorOf = async (res: Response) => ((await res.json()) as ErrorBody).error;

describe('GET /v1/staff/listings', () => {
  it.each(['owner', 'admin', 'agent'] as const)(
    'shows %s the owner and the notes',
    async (role) => {
      const res = await world().send('GET', LIST, role);
      expect(res.status).toBe(200);
      const page = pageSchema(staffListingSchema).parse(await res.json());
      expect(page.items).toHaveLength(2);
      for (const item of page.items) {
        expect(item.owner).toEqual({ name: 'Sample Owner', phone: '+9647501234567' });
        expect(item.internalNotes).toBe('Owner prefers calls after five.');
      }
    },
  );

  it('shows a viewer every house without the owner or the notes', async () => {
    const res = await world().send('GET', LIST, 'viewer');
    const body = JSON.stringify(await res.json());
    expect(res.status).toBe(200);
    expect(body).not.toContain('Sample Owner');
    expect(body).not.toContain('+9647501234567');
    expect(body).not.toContain('internalNotes');
    expect(body).not.toContain('"owner"');
  });

  it('shows a photographer only their own houses, without private fields', async () => {
    const { send, assigned } = world();
    const res = await send('GET', LIST, 'photographer');
    const page = pageSchema(staffListingSchema).parse(await res.json());
    expect(page.items.map(({ id }) => id)).toEqual([assigned.id]);
    expect(page.items[0]?.owner).toBeUndefined();
    expect(page.items[0]?.internalNotes).toBeUndefined();
  });

  it('refuses a stranger and a cursor that is not ours', async () => {
    const { send } = world();
    expect((await send('GET', LIST, null)).status).toBe(401);
    const res = await send('GET', `${LIST}?cursor=bm90LWEtY3Vyc29y`, 'owner');
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { rule: 'cursor' },
    });
  });
});

describe('GET /v1/staff/listings/{id}', () => {
  it('answers the house with its version as the ETag', async () => {
    const { send, house } = world();
    const res = await send('GET', `${LIST}/${house.id}`, 'agent');
    expect(res.status).toBe(200);
    expect(res.headers.get('ETag')).toBe('"3"');
    expect(staffListingSchema.parse(await res.json()).owner?.name).toBe('Sample Owner');
  });

  it('keeps a photographer to houses assigned to them, without private fields', async () => {
    const { send, house, assigned } = world();
    expect((await send('GET', `${LIST}/${house.id}`, 'photographer')).status).toBe(403);
    const res = await send('GET', `${LIST}/${assigned.id}`, 'photographer');
    expect(res.status).toBe(200);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain('Sample Owner');
    expect(body).not.toContain('internalNotes');
  });

  it('answers 404 for a house that does not exist', async () => {
    const res = await world().send('GET', `${LIST}/00000000-0000-7000-8000-0000000009ff`, 'owner');
    expect(res.status).toBe(404);
  });
});

describe('POST /v1/staff/listings', () => {
  const create = (send: ReturnType<typeof world>['send'], role: StaffRole, key = KEY) =>
    send('POST', LIST, role, { listing: listingWrite() }, { 'Idempotency-Key': key });

  it('adds a draft once per key', async () => {
    const { send, memory } = world();
    const first = await create(send, 'agent');
    expect(first.status).toBe(201);
    const created = staffListingSchema.parse(await first.json());
    expect(created).toMatchObject({ status: 'draft', version: 1, createdBy: TEST_STAFF_IDS.agent });
    const again = await create(send, 'agent');
    expect(again.status).toBe(201);
    expect(staffListingSchema.parse(await again.json()).id).toBe(created.id);
    expect(memory.listingStore.state.listings.size).toBe(3);
  });

  it('needs an idempotency key', async () => {
    const res = await world().send('POST', LIST, 'owner', { listing: listingWrite() });
    expect(res.status).toBe(400);
  });

  it.each(['photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const res = await create(world().send, role);
    expect(res.status).toBe(403);
  });

  it('counts every write against the member, before the key', async () => {
    const { send, hits } = world(0);
    const res = await create(send, 'owner');
    expect(res.status).toBe(429);
    expect(hits.map(({ rule, subject }) => [rule.name, subject])).toEqual([
      ['staffListings.write', expect.any(String)],
    ]);
  });
});

describe('versioned writes', () => {
  it('saves the house when If-Match names the body version, and refuses an old one', async () => {
    const { send, house } = world();
    const body = { version: 3, listing: listingWrite({ title: { ckb: 'ناوی نوێ' } }) };
    const mismatch = await send('PUT', `${LIST}/${house.id}`, 'owner', body, { 'If-Match': '"2"' });
    expect(mismatch.status).toBe(422);
    expect((await errorOf(mismatch)).details).toEqual({ rule: 'if_match' });
    const saved = await send('PUT', `${LIST}/${house.id}`, 'owner', body, { 'If-Match': '"3"' });
    expect(saved.status).toBe(200);
    expect(saved.headers.get('ETag')).toBe('"4"');
    const stale = await send('PUT', `${LIST}/${house.id}`, 'owner', body);
    expect(stale.status).toBe(409);
    expect((await errorOf(stale)).code).toBe('VERSION_CONFLICT');
  });

  it('sets the price and keeps it in the history', async () => {
    const { send, house } = world();
    const price = { ...listingWrite().price, ours: 14_000_000 };
    const res = await send('PUT', `${LIST}/${house.id}/prices`, 'agent', { version: 3, price });
    expect(res.status).toBe(200);
    const history = await send('GET', `${LIST}/${house.id}/prices`, 'viewer');
    const page = priceHistoryPageSchema.parse(await history.json());
    expect(page.items[0]).toMatchObject({
      field: 'ours',
      oldValue: 14_500_000,
      newValue: 14_000_000,
    });
  });

  it('lets only managers publish and feature, and maps rules to 422', async () => {
    const { send, house } = world();
    const status = (role: StaffRole, version: number, to: string) =>
      send('POST', `${LIST}/${house.id}/status`, role, { version, status: to });
    expect((await status('agent', 3, 'in_review')).status).toBe(200);
    expect((await status('agent', 4, 'published')).status).toBe(403);
    expect((await status('admin', 4, 'published')).status).toBe(200);
    const until = new Date(Date.now() + 86_400_000).toISOString();
    const feature = { version: 5, featured: { until, rank: 1 } };
    expect((await send('POST', `${LIST}/${house.id}/feature`, 'agent', feature)).status).toBe(403);
    const tooFar = { version: 5, featured: { until: '2099-01-01T00:00:00.000Z', rank: 1 } };
    const refused = await send('POST', `${LIST}/${house.id}/feature`, 'owner', tooFar);
    expect(refused.status).toBe(422);
    const unfeatured = await send('POST', `${LIST}/${house.id}/unfeature`, 'owner', { version: 5 });
    expect(unfeatured.status).toBe(200);
  });

  it('keeps a photographer and a viewer out of every write', async () => {
    const { send, assigned } = world();
    const body = { version: 3, listing: listingWrite() };
    for (const role of ['photographer', 'viewer'] as const) {
      expect((await send('PUT', `${LIST}/${assigned.id}`, role, body)).status).toBe(403);
    }
  });
});

describe('the owner and notes for those who handle the deal', () => {
  const OWNER_FIELDS = {
    owner: { name: 'Sample Owner', phone: '+9647501234567' },
    internalNotes: 'Owner prefers calls after five.',
  };
  const parsed = async (res: Response) => {
    expect(res.status).toBeLessThan(300);
    return staffListingSchema.parse(await res.json());
  };

  it.each(['owner', 'admin', 'agent'] as const)(
    'are in every answer to %s: list, get and each write',
    async (role) => {
      const { send, house } = world();
      const path = `${LIST}/${house.id}`;
      const list = pageSchema(staffListingSchema).parse(
        await (await send('GET', LIST, role)).json(),
      );
      for (const item of list.items) expect(item).toMatchObject(OWNER_FIELDS);
      expect(await parsed(await send('GET', path, role))).toMatchObject(OWNER_FIELDS);
      const created = await send(
        'POST',
        LIST,
        role,
        { listing: listingWrite() },
        {
          'Idempotency-Key': `owner-fields-${role}`,
        },
      );
      expect(await parsed(created)).toMatchObject(OWNER_FIELDS);
      const saved = await send('PUT', path, role, {
        version: 3,
        listing: listingWrite({ title: { ckb: 'ناوی نوێ' } }),
      });
      expect(await parsed(saved)).toMatchObject(OWNER_FIELDS);
      const price = { ...listingWrite().price, ours: 14_000_000 };
      const priced = await send('PUT', `${path}/prices`, role, { version: 4, price });
      expect(await parsed(priced)).toMatchObject(OWNER_FIELDS);
      const reviewed = await send('POST', `${path}/status`, role, {
        version: 5,
        status: 'in_review',
      });
      expect(await parsed(reviewed)).toMatchObject(OWNER_FIELDS);
      if (role === 'agent') return;
      const published = await send('POST', `${path}/status`, role, {
        version: 6,
        status: 'published',
      });
      expect(await parsed(published)).toMatchObject(OWNER_FIELDS);
      const until = new Date(Date.now() + 86_400_000).toISOString();
      const featured = await send('POST', `${path}/feature`, role, {
        version: 7,
        featured: { until, rank: 1 },
      });
      expect(await parsed(featured)).toMatchObject(OWNER_FIELDS);
      const unfeatured = await send('POST', `${path}/unfeature`, role, { version: 8 });
      expect(await parsed(unfeatured)).toMatchObject(OWNER_FIELDS);
    },
  );
});
