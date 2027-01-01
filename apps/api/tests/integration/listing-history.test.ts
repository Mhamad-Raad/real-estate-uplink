import { listingHistoryPageSchema } from '@uplink/contracts';
import { auditLog } from '@uplink/db';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { listingHistoryQuery } from '../../src/modules/listings/infrastructure/drizzle-listing-history.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT, errorOf, OWNER, PHOTOGRAPHER } from '../support/route-database.ts';

const database = await listingDatabase('listing_history');
const { db, send, useCases, writes, transactions, versionOf } = database;
afterAll(database.close);

const pathOf = (id: string, query = '') => `/v1/staff/listings/${id}/history${query}`;
const newHouse = async () => (await useCases.createListing(as(AGENT), houseIn(uniqueWord()))).id;

const read = async (id: string, role = 'owner', query = '') => {
  const res = await send('GET', pathOf(id, query), role);
  expect(res.status).toBe(200);
  return listingHistoryPageSchema.parse(await res.json());
};

describe('GET /v1/staff/listings/{id}/history', () => {
  it('tells what the writes left in the audit log, by whom, newest first', async () => {
    const house = houseIn(uniqueWord());
    const { id } = await useCases.createListing(as(AGENT), house);
    const phone = '+9647500000992';
    const listing = { ...house, owner: { name: 'Changed Sample Owner', phone } };
    await useCases.updateListing(as(OWNER), { id, version: 1, listing });
    await useCases.changeListingStatus(as(AGENT), { id, version: 2, status: 'in_review' });
    const { items, nextCursor } = await read(id);
    expect(nextCursor).toBeNull();
    expect(items.map(({ actor, action, changes }) => [actor?.name, action, changes])).toEqual([
      ['Sample agent', 'change_status', [{ field: 'status', before: 'draft', after: 'in_review' }]],
      ['Sample owner', 'update', [{ field: 'owner' }]],
      ['Sample agent', 'create', []],
    ]);
    const answer = JSON.stringify(items);
    expect(answer).not.toContain(phone);
    expect(answer).not.toContain('Changed Sample Owner');
    expect(answer).not.toContain('203.0.113.7');
    expect(answer).not.toContain('request-');
  });

  it('keeps to its house, and to the log of houses', async () => {
    const [id] = [await newHouse(), await newHouse()];
    const change = { action: 'media.remove', before: null, after: {}, at: new Date() };
    await db.insert(auditLog).values({ ...change, entity: 'media', entityId: id });
    expect((await read(id)).items.map(({ action }) => action)).toEqual(['create']);
  });

  it('tells a change of the system without a name', async () => {
    const id = await newHouse();
    await transactions.run(() =>
      writes.audit.recordSystemWrite({
        action: 'listing.agreement.replace',
        entity: 'listing',
        entityId: id,
        before: { ownerAgreementMediaId: null },
        after: { ownerAgreementMediaId: '00000000-0000-7000-9000-000000000001' },
      }),
    );
    const [entry] = (await read(id)).items;
    expect(entry).toMatchObject({ actor: null, changes: [{ field: 'agreement' }] });
  });

  it('shows a photographer only their own houses, and never that the owner changed', async () => {
    const house = houseIn(uniqueWord());
    const { id } = await useCases.createListing(as(AGENT), house);
    expect((await send('GET', pathOf(id), 'photographer')).status).toBe(403);
    await useCases.updateListing(as(AGENT), {
      id,
      version: 1,
      listing: { ...house, internalNotes: 'Key at the office.' },
    });
    const photographerId = PHOTOGRAPHER.id;
    await useCases.assignPhotographer(as(AGENT), { id, version: 2, photographerId });
    for (const role of ['photographer', 'viewer']) {
      const { items } = await read(id, role);
      expect(items[1]).toMatchObject({ action: 'update', changes: [] });
      expect(JSON.stringify(items)).not.toMatch(/internalNotes|owner/i);
    }
    const version = await versionOf(id);
    await useCases.assignPhotographer(as(AGENT), { id, version, photographerId: null });
    expect((await send('GET', pathOf(id), 'photographer')).status).toBe(403);
  });

  it('pages without a skip or a repeat, also over changes of the same moment', async () => {
    const id = await newHouse();
    const at = new Date('2026-12-20T08:00:00.123Z');
    const row = { actorId: AGENT.id, action: 'listing.update', entity: 'listing', entityId: id };
    await db
      .insert(auditLog)
      .values([1, 2, 3, 4].map(() => ({ ...row, before: { title: 1 }, after: { title: 2 }, at })));
    const all = (await read(id)).items.map((entry) => entry.id);
    expect(all).toHaveLength(5);
    const seen: number[] = [];
    let query = '?limit=2';
    for (;;) {
      const page = await read(id, 'owner', query);
      seen.push(...page.items.map((entry) => entry.id));
      if (page.nextCursor === null) break;
      query = `?limit=2&cursor=${page.nextCursor}`;
    }
    expect(seen).toEqual(all);
  });

  it('refuses a stranger, a missing house, a limit too high and the cursor of another house', async () => {
    const [id, other] = [await newHouse(), await newHouse()];
    await useCases.changeListingStatus(as(AGENT), { id, version: 1, status: 'in_review' });
    const { nextCursor } = await read(id, 'owner', '?limit=1');
    expect((await send('GET', pathOf(id))).status).toBe(401);
    const missing = '00000000-0000-7000-8000-0000000009ff';
    expect((await send('GET', pathOf(missing), 'owner')).status).toBe(404);
    expect((await send('GET', pathOf(id, '?limit=51'), 'owner')).status).toBe(400);
    const res = await send('GET', pathOf(other, `?cursor=${nextCursor ?? ''}`), 'owner');
    expect(res.status).toBe(422);
    expect((await errorOf(res)).details).toEqual({ rule: 'cursor' });
  });

  it('reads one house from the index in a long log', async () => {
    const id = await newHouse();
    await db.execute(sql`
      insert into audit_log (action, entity, entity_id, before, after, at)
      select 'listing.update', 'listing', 'house-' || (n % 500), '{}', '{}',
        now() - n * interval '1 minute'
      from generate_series(1, 20000) n`);
    for (const after of [null, { key: Date.now() * 1000, id: 1_000_000 }]) {
      const query = listingHistoryQuery(db, id, { after, limit: 20 });
      const plan = await db.execute<{ 'QUERY PLAN': string }>(sql`explain ${query}`);
      const text = plan.rows.map((row) => row['QUERY PLAN']).join('\n');
      expect(text).toContain('audit_log_entity_entity_id_at_index');
      expect(text).not.toContain('Seq Scan on audit_log');
    }
  });
});
