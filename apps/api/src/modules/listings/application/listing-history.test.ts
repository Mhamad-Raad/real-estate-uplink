import { describe, expect, it } from 'vitest';
import {
  InMemoryListingStore,
  pageOfRecords,
} from '../../../../tests/support/in-memory-listings.ts';
import { cashPrice, NOW, savedListing, staff } from '../../../../tests/support/listing-fixtures.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { createListListingHistory, PART_OF } from './listing-history.ts';
import { listingSnapshot } from './listing-audit.ts';
import type { ListingHistoryReader, ListingHistoryRecord } from './read-ports.ts';

const FIRST_PAGE = { after: null, limit: 20 };
const ACTOR = { id: 'agent-1', name: 'Sample Agent' };

/** A house given to photographer-1, and whatever the log holds of it. */
const world = (...kept: Partial<ListingHistoryRecord>[]) => {
  const store = new InMemoryListingStore();
  const house = store.seed(savedListing({ photographerId: 'photographer-1' }));
  const items = kept.map((record, index) => ({
    id: index + 1,
    actor: ACTOR,
    before: {},
    after: {},
    at: NOW,
    ...record,
  }));
  const asked: string[] = [];
  const history: ListingHistoryReader = {
    list: (id, { keys }, slice) => {
      asked.push(id);
      return Promise.resolve(pageOfRecords(items, keys, slice));
    },
  };
  const list = createListListingHistory({ listings: store.listings, history });
  const changesFor = async (role: StaffRole) =>
    (await list(staff(role), house.id, FIRST_PAGE)).items;
  return { list, house, asked, changesFor };
};

const PRIVATE_EDIT = {
  before: { title: { ckb: 'a' }, owner: { name: '[private]' }, internalNotes: null },
  after: { title: { ckb: 'b' }, owner: { name: '[private]' }, internalNotes: '[private]' },
};

describe('the history of a house', () => {
  it('has a word, or none on purpose, for every audited field', () => {
    const told = Object.keys(listingSnapshot(savedListing()));
    const valued = ['status', 'price'];
    expect(told.filter((key) => !valued.includes(key) && !(key in PART_OF))).toEqual([]);
    // What the media module audits on the house.
    expect(PART_OF).toMatchObject({ photoIds: 'photos', ownerAgreementMediaId: 'agreement' });
  });

  it.each(['owner', 'admin', 'agent'] as const)(
    'names the owner and the notes to %s, without their values',
    async (role) => {
      const [entry] = await world(PRIVATE_EDIT).changesFor(role);
      expect(entry).toMatchObject({ action: 'update', actor: ACTOR });
      expect(entry?.changes).toEqual([
        { field: 'title' },
        { field: 'owner' },
        { field: 'internalNotes' },
      ]);
    },
  );

  it.each(['photographer', 'viewer'] as const)(
    'keeps from %s that the owner or the notes changed',
    async (role) => {
      const ownerOnly = { before: { owner: {} }, after: { owner: {} } };
      const entries = await world(PRIVATE_EDIT, ownerOnly).changesFor(role);
      expect(entries.map(({ changes }) => changes)).toEqual([[{ field: 'title' }]]);
    },
  );

  it.each(['photographer', 'viewer'] as const)(
    'calls a price changed beside the notes a price change to %s, as if it were alone',
    async (role) => {
      const lower = { ...cashPrice, ours: cashPrice.ours - 100 };
      const edit = {
        before: { price: cashPrice, internalNotes: null },
        after: { price: lower, internalNotes: '[private]' },
      };
      expect((await world(edit).changesFor('owner'))[0]?.action).toBe('update');
      expect((await world(edit).changesFor(role))[0]?.action).toBe('change_price');
    },
  );

  it('keeps a photographer to their own houses, before reading the log', async () => {
    const { list, house, asked } = world();
    const other = staff('photographer', 'photographer-2');
    await expect(list(other, house.id, FIRST_PAGE)).rejects.toMatchObject({ kind: 'forbidden' });
    expect(asked).toEqual([]);
  });

  it('answers not found for a missing house, before reading the log', async () => {
    const { list, asked } = world();
    const missing = '00000000-0000-7000-8000-0000000009ff';
    await expect(list(staff('owner'), missing, FIRST_PAGE)).rejects.toMatchObject({
      kind: 'not_found',
    });
    expect(asked).toEqual([]);
  });

  it('tells a new house without listing everything it started with', async () => {
    const [entry] = await world({
      before: null,
      after: listingSnapshot(savedListing()),
    }).changesFor('owner');
    expect(entry).toMatchObject({ action: 'create', changes: [] });
  });

  it('tells the status and the prices with their values', async () => {
    const lower = { ...cashPrice, ours: cashPrice.ours - 100 };
    const [moved, priced] = await world(
      {
        before: { status: 'draft', publishedAt: null },
        after: { status: 'published', publishedAt: NOW.toISOString() },
      },
      {
        before: { price: cashPrice, priceUsdCents: 2 },
        after: { price: lower, priceUsdCents: 1 },
      },
    ).changesFor('viewer');
    expect(moved).toMatchObject({ action: 'change_status' });
    expect(moved?.changes).toEqual([{ field: 'status', before: 'draft', after: 'published' }]);
    expect(priced).toMatchObject({ action: 'change_price' });
    expect(priced?.changes).toEqual([
      {
        field: 'ours',
        before: { amount: cashPrice.ours, currency: 'USD' },
        after: { amount: lower.ours, currency: 'USD' },
      },
    ]);
  });

  it('tells both prices when the currency changed, and new terms by name only', async () => {
    const terms = { kind: 'installments', downPayment: 1, monthlyPayment: 1, months: 12 };
    const [entry] = await world({
      before: { price: cashPrice },
      after: { price: { ...cashPrice, currency: 'IQD', terms } },
    }).changesFor('owner');
    expect(entry?.changes.map(({ field }) => field)).toEqual(['official', 'ours', 'terms']);
  });

  it('tells photographers, photo orders and agreements without ids', async () => {
    const entries = await world(
      { before: { photographerId: null }, after: { photographerId: 'photographer-1' } },
      { before: { photoIds: ['a', 'b'] }, after: { photoIds: ['b', 'a'] } },
      {
        actor: null,
        before: { ownerAgreementMediaId: null },
        after: { ownerAgreementMediaId: 'c' },
      },
    ).changesFor('owner');
    expect(entries.map(({ action, changes }) => [action, changes])).toEqual([
      ['assign', [{ field: 'photographer' }]],
      ['update', [{ field: 'photos' }]],
      ['update', [{ field: 'agreement' }]],
    ]);
    expect(entries[2]?.actor).toBeNull();
  });

  it('leaves out, for every role, a change with nothing to tell', async () => {
    const cleared = { actor: null, before: { rooms: 2 }, after: null };
    const derived = { before: { priceUsdCents: 1 }, after: { priceUsdCents: 2 } };
    const unreadable = {
      before: { status: 'gone', price: 1 },
      after: { status: 'draft', price: 2 },
    };
    for (const role of ['owner', 'admin', 'agent', 'photographer', 'viewer'] as const) {
      expect(await world(cleared, derived, unreadable).changesFor(role)).toEqual([]);
    }
  });

  it('reads on past a page with nothing to tell, to the end of the log', async () => {
    const unreadable = { before: { status: 'gone' }, after: { status: 'draft' } };
    const title = { before: { title: 1 }, after: { title: 2 } };
    const { list, house } = world(unreadable, unreadable, title, unreadable);
    const first = await list(staff('owner'), house.id, { after: null, limit: 1 });
    expect(first.items.map(({ id }) => id)).toEqual([3]);
    const rest = await list(staff('owner'), house.id, { after: first.next, limit: 1 });
    expect(rest).toEqual({ items: [], next: null });
  });
});
