import { describe, expect, it } from 'vitest';
import { InMemoryListingStore } from '../../../../tests/support/in-memory-listings.ts';
import { cashPrice, NOW, savedListing, staff } from '../../../../tests/support/listing-fixtures.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { createListListingHistory, PART_OF } from './listing-history.ts';
import { listingSnapshot } from './listing-audit.ts';
import type { ListingHistoryRecord } from './read-ports.ts';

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
  const history = {
    list: (id: string) => {
      asked.push(id);
      return Promise.resolve({ items, next: null });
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
      const [both, owner] = await world(PRIVATE_EDIT, ownerOnly).changesFor(role);
      expect(both?.changes).toEqual([{ field: 'title' }]);
      expect(owner).toMatchObject({ action: 'update', changes: [] });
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

  it('leaves out a value it cannot read, and a field it does not know', async () => {
    const [entry] = await world({
      before: { status: 'gone', price: 'x', secret: 1 },
      after: { status: 'draft', price: null, secret: 2 },
    }).changesFor('owner');
    expect(entry).toMatchObject({ action: 'update', changes: [] });
  });
});
