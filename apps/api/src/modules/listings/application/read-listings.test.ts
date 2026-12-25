import { normalizeSearchText } from '@uplink/i18n';
import { describe, expect, it } from 'vitest';
import { savedListing, staff } from '../../../../tests/support/listing-fixtures.ts';
import { InMemoryListingStore } from '../../../../tests/support/in-memory-listings.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import {
  createGetStaffListing,
  createListPriceHistory,
  createListStaffListings,
} from './read-listings.ts';
import type { StaffListingSearch } from './read-ports.ts';

const FIRST_PAGE = { after: null, limit: 20 };

const world = () => {
  const store = new InMemoryListingStore();
  const house = store.seed(savedListing());
  const assigned = store.seed(
    savedListing({
      id: '00000000-0000-7000-8000-000000000102',
      code: 'UPL-0102',
      photographerId: 'photographer-1',
    }),
  );
  const calls: Parameters<StaffListingSearch['list']>[] = [];
  const reads = store.readDependencies();
  const search: StaffListingSearch = {
    ...reads.search,
    list: (...args) => {
      calls.push(args);
      return reads.search.list(...args);
    },
  };
  return { deps: { ...reads, search }, house, assigned, calls };
};

describe('listing reads', () => {
  it('searches by the normalised words, newest change first by default', async () => {
    const { deps, calls } = world();
    await createListStaffListings(deps)(staff('agent'), { q: '  Villa  كۆشک ' }, FIRST_PAGE);
    const [filter, order, scope] = calls[0] ?? [];
    expect(filter?.words).toEqual(['villa', normalizeSearchText('کۆشک')]);
    expect(order).toEqual({ by: 'updated', order: 'desc' });
    expect(scope).toEqual({ kind: 'all' });
  });

  it('keeps a photographer to houses assigned to them', async () => {
    const { deps, calls, assigned } = world();
    const page = await createListStaffListings(deps)(staff('photographer'), {}, FIRST_PAGE);
    expect(calls[0]?.[2]).toEqual({ kind: 'assignedTo', staffId: 'photographer-1' });
    expect(page.items.map(({ listing }) => listing.id)).toEqual([assigned.id]);
  });

  it.each<[StaffRole, boolean]>([
    ['owner', true],
    ['admin', true],
    ['agent', true],
    ['viewer', false],
  ])('shows private fields to %s: %s', async (role, shows) => {
    const { deps, house } = world();
    const view = await createGetStaffListing(deps)(staff(role), house.id);
    expect(view.showsPrivate).toBe(shows);
  });

  it('shows a photographer their house without private fields, and no other house', async () => {
    const { deps, house, assigned } = world();
    const get = createGetStaffListing(deps);
    expect((await get(staff('photographer'), assigned.id)).showsPrivate).toBe(false);
    await expect(get(staff('photographer'), house.id)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('answers not found for a missing house, also for its price history', async () => {
    const { deps } = world();
    const missing = '00000000-0000-7000-8000-0000000009ff';
    await expect(createGetStaffListing(deps)(staff('owner'), missing)).rejects.toMatchObject({
      kind: 'not_found',
    });
    await expect(
      createListPriceHistory(deps)(staff('owner'), missing, FIRST_PAGE),
    ).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('keeps the price history of a house to those who may see it', async () => {
    const { deps, house } = world();
    const history = createListPriceHistory(deps);
    await expect(history(staff('viewer'), house.id, FIRST_PAGE)).resolves.toEqual({
      items: [],
      next: null,
    });
    await expect(history(staff('photographer'), house.id, FIRST_PAGE)).rejects.toMatchObject({
      kind: 'forbidden',
    });
  });
});
