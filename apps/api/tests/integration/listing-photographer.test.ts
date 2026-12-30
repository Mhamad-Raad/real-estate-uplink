import { randomUUID } from 'node:crypto';
import {
  housePhotographersSchema,
  pageSchema,
  staffListingSchema,
  type StaffListing,
} from '@uplink/contracts';
import { auditLog, staff } from '@uplink/db';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT, errorOf, PHOTOGRAPHER } from '../support/route-database.ts';

const database = await listingDatabase('listing_photographer');
const { db, send, useCases, versionOf } = database;
afterAll(database.close);

const LIST = '/v1/staff/listings';
const newHouse = async () => (await useCases.createListing(as(AGENT), houseIn(uniqueWord()))).id;

/** A member of this test's own, so changing them leaves the other tests alone. */
const addMember = async (role: 'photographer' | 'agent' = 'photographer') => {
  const id = randomUUID();
  const word = uniqueWord();
  const member = { id, role, name: `Sample ${word}`, email: `${word}@example.com`, isSample: true };
  await db.insert(staff).values(member);
  return member;
};

const assign = async (id: string, photographerId: string | null, role = 'agent') =>
  send('PUT', `${LIST}/${id}/photographer`, role, { version: await versionOf(id), photographerId });

const assigned = async (id: string, photographerId: string | null) => {
  const res = await assign(id, photographerId);
  expect(res.status).toBe(200);
  return staffListingSchema.parse(await res.json());
};

/** What the photographer with this id gets now. */
const asPhotographer = (id: string) => {
  const get = (path: string) =>
    send('GET', path, 'photographer', undefined, { 'X-Test-Staff-Id': id });
  return {
    get,
    houses: async () => {
      const res = await get(LIST);
      expect(res.status).toBe(200);
      return pageSchema(staffListingSchema)
        .parse(await res.json())
        .items.map((house: StaffListing) => house.id);
    },
  };
};

describe('assigning a photographer on Postgres', () => {
  it('gives them that house only, at once, and takes it away at once', async () => {
    const [house, other] = [await newHouse(), await newHouse()];
    const { id } = await addMember();
    const theirs = asPhotographer(id);
    expect(await theirs.houses()).toEqual([]);
    const saved = await assigned(house, id);
    expect(saved).toMatchObject({ photographerId: id, version: 2 });
    expect(await theirs.houses()).toEqual([house]);
    const read = await theirs.get(`${LIST}/${house}`);
    expect(read.status).toBe(200);
    expect(await read.text()).not.toMatch(/"(owner|internalNotes)":/);
    expect((await theirs.get(`${LIST}/${other}`)).status).toBe(403);

    expect((await assigned(house, null)).photographerId).toBeNull();
    expect(await theirs.houses()).toEqual([]);
    expect((await theirs.get(`${LIST}/${house}`)).status).toBe(403);
    expect((await theirs.get(`${LIST}/${house}/prices`)).status).toBe(403);
    expect((await theirs.get(`${LIST}/${house}/photographers`)).status).toBe(403);
  });

  it('keeps who assigned whom in the audit log', async () => {
    const house = await newHouse();
    await assigned(house, PHOTOGRAPHER.id);
    const entries = await db
      .select({ actorId: auditLog.actorId, before: auditLog.before, after: auditLog.after })
      .from(auditLog)
      .where(and(eq(auditLog.entityId, house), eq(auditLog.action, 'listing.assignPhotographer')));
    expect(entries).toEqual([
      {
        actorId: AGENT.id,
        before: { photographerId: null },
        after: { photographerId: PHOTOGRAPHER.id },
      },
    ]);
    await assigned(house, null);
  });

  it('refuses a member who cannot take houses, and names the rule', async () => {
    const house = await newHouse();
    const agent = await addMember('agent');
    const off = await addMember();
    await db.update(staff).set({ banned: true }).where(eq(staff.id, off.id));
    for (const id of [agent.id, off.id, randomUUID()]) {
      const res = await assign(house, id);
      expect(res.status).toBe(422);
      expect(await errorOf(res)).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: { rule: 'photographer_unavailable' },
      });
    }
    expect(await versionOf(house)).toBe(1);
  });

  it.each(['photographer', 'viewer'])('is refused to a %s', async (role) => {
    const house = await newHouse();
    const res = await assign(house, PHOTOGRAPHER.id, role);
    expect(res.status).toBe(403);
    expect(await versionOf(house)).toBe(1);
  });

  it('keeps the house when its photographer is switched off, and nobody new can be them', async () => {
    const house = await newHouse();
    const member = await addMember();
    await assigned(house, member.id);
    await db.update(staff).set({ banned: true }).where(eq(staff.id, member.id));
    const version = await versionOf(house);
    const listing = houseIn(uniqueWord());
    const saved = await useCases.updateListing(as(AGENT), { id: house, version, listing });
    expect(saved).toMatchObject({ photographerId: member.id, version: version + 1 });
    expect((await assign(await newHouse(), member.id)).status).toBe(422);
    expect((await assigned(house, null)).photographerId).toBeNull();
  });
});

describe('switching a photographer off while a house is given to them', () => {
  it('refuses the house once they are off', async () => {
    const [house, member] = [await newHouse(), await addMember()];
    const { assignment } = await db.transaction(async (tx) => {
      await tx.update(staff).set({ banned: true }).where(eq(staff.id, member.id));
      const started = assign(house, member.id);
      await expect
        .poll(
          async () => {
            const waiting = await db.execute<{ count: number }>(
              sql`select count(*)::int as count from pg_stat_activity
                where datname = current_database() and wait_event_type = 'Lock'`,
            );
            return waiting.rows[0]?.count;
          },
          { timeout: 15_000 },
        )
        .toBeGreaterThan(0);
      return { assignment: started };
    });
    expect((await assignment).status).toBe(422);
    expect(await versionOf(house)).toBe(1);
  });
});

describe('who a house can go to', () => {
  const choicesOf = async (house: string, role: string) => {
    const res = await send('GET', `${LIST}/${house}/photographers`, role);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toMatch(/email|@|role|banned/i);
    return housePhotographersSchema.parse(JSON.parse(text));
  };

  it('holds names only: active photographers, and the one it has when they are not', async () => {
    const house = await newHouse();
    const [active, moved, agent] = [await addMember(), await addMember(), await addMember('agent')];
    await assigned(house, moved.id);
    await db.update(staff).set({ role: 'viewer' }).where(eq(staff.id, moved.id));
    const choices = await choicesOf(house, 'agent');
    expect(choices[0]).toEqual({ id: moved.id, name: moved.name, isAvailable: false });
    expect(choices).toContainEqual({ id: active.id, name: active.name, isAvailable: true });
    expect(choices.map(({ id }) => id)).not.toContain(agent.id);
    expect(choices.filter(({ isAvailable }) => !isAvailable)).toHaveLength(1);
    expect(await choicesOf(house, 'viewer')).toEqual([choices[0]]);
    expect(await choicesOf(await newHouse(), 'viewer')).toEqual([]);
  });
});

describe('a save and an assignment at the same moment', () => {
  it('lets one win and never undoes the other', async () => {
    for (let round = 0; round < 8; round += 1) {
      const house = await newHouse();
      const title = uniqueWord();
      const [save, assignment] = await Promise.allSettled([
        useCases.updateListing(as(AGENT), { id: house, version: 1, listing: houseIn(title) }),
        useCases.assignPhotographer(as(AGENT), {
          id: house,
          version: 1,
          photographerId: PHOTOGRAPHER.id,
        }),
      ]);
      const lost = [save, assignment].filter(({ status }) => status === 'rejected');
      expect(lost).toHaveLength(1);
      expect(lost[0]).toMatchObject({ reason: { code: 'VERSION_CONFLICT' } });
      const { listing } = await useCases.getListing(as(AGENT), house);
      expect(listing.version).toBe(2);
      expect(listing.title.ckb === title).toBe(save.status === 'fulfilled');
      expect(listing.photographerId).toBe(
        assignment.status === 'fulfilled' ? PHOTOGRAPHER.id : null,
      );
      await assigned(house, null);
    }
  });
});
