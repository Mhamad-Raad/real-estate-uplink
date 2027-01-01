import { listingHistoryPageSchema } from '@uplink/contracts';
import { expect, it } from 'vitest';
import { expectFailure } from './expect-error.ts';
import type { ListingsApi, ListingsContractSetup } from './listings-contract.ts';

const readHistory = async (api: ListingsApi, id: string) =>
  listingHistoryPageSchema.parse(await api.listListingHistory(id, { limit: 50 })).items;

/** The history read one change at a time: hidden changes must leave no empty page behind. */
const pagesOf = async (api: ListingsApi, id: string) => {
  const pages = [];
  let cursor: string | undefined;
  do {
    const page = await api.listListingHistory(id, { limit: 1, ...(cursor && { cursor }) });
    pages.push(page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return pages;
};

/** Every kind of house write is told, newest first, in pages that neither skip nor repeat. */
const keepsTheHistory = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const { id, price } = await staff.createListing(house, { idempotencyKey: newKey() });
  const ours = price.ours - 100;
  await staff.setListingPrices(id, { version: 1, price: { ...price, ours } });
  const listing = { ...house, price: { ...price, ours }, title: { ...house.title, en: 'New' } };
  await staff.saveListing(id, { version: 2, listing });
  await staff.changeListingStatus(id, { version: 3, status: 'in_review' });

  const entries = await readHistory(staff, id);
  const { currency } = price;
  expect(entries.map(({ action, changes }) => ({ action, changes }))).toEqual([
    {
      action: 'change_status',
      changes: [{ field: 'status', before: 'draft', after: 'in_review' }],
    },
    { action: 'update', changes: [{ field: 'title' }] },
    {
      action: 'change_price',
      changes: [
        {
          field: 'ours',
          before: { amount: price.ours, currency },
          after: { amount: ours, currency },
        },
      ],
    },
    { action: 'create', changes: [] },
  ]);
  expect(entries.every(({ actor }) => actor !== null && actor.name !== '')).toBe(true);

  const first = await staff.listListingHistory(id, { limit: 3 });
  expect(first.items).toEqual(entries.slice(0, 3));
  const rest = await staff.listListingHistory(id, { limit: 3, cursor: first.nextCursor ?? '' });
  expect(rest).toEqual({ items: entries.slice(3), nextCursor: null });
};

/** That the owner or the notes changed is only for those who see them on the house. */
const keepsPrivatePartsOfTheHistory = async (setup: ListingsContractSetup) => {
  const { staff, viewer, photographer, photographerId, write, newKey } = await setup();
  const house = write();
  const { id } = await staff.createListing(house, { idempotencyKey: newKey() });
  const owner = { name: 'Another Sample Owner', phone: '+9647500000991' };
  const listing = { ...house, owner, internalNotes: 'Rings after five.' };
  await staff.saveListing(id, { version: 1, listing });

  await expectFailure(photographer.listListingHistory(id, { limit: 5 }), 'FORBIDDEN');
  await staff.assignPhotographer(id, { version: 2, photographerId });
  const told = await readHistory(staff, id);
  expect(told[0]).toMatchObject({ action: 'assign', changes: [{ field: 'photographer' }] });
  expect(told[1]?.changes).toEqual([{ field: 'owner' }, { field: 'internalNotes' }]);
  expect(JSON.stringify(told)).not.toMatch(/Another Sample Owner|9647500000991|Rings/);
  // A price changed beside the notes is a price change to those who do not see the notes.
  const price = { ...house.price, ours: house.price.ours - 100 };
  const both = { ...listing, price, internalNotes: 'Rings after six.' };
  await staff.saveListing(id, { version: 3, listing: both });
  expect((await readHistory(staff, id))[0]?.action).toBe('update');
  for (const api of [viewer, photographer]) {
    const seen = await readHistory(api, id);
    expect(seen.map(({ action }) => action)).toEqual(['change_price', 'assign', 'create']);
    expect(seen[0]?.changes.map(({ field }) => field)).toEqual(['ours']);
    expect(await pagesOf(api, id)).toEqual(seen.map((entry) => [entry]));
  }
  // The setups may share one database, and other tests give this photographer their houses.
  await staff.assignPhotographer(id, { version: 4, photographerId: null });
  await expectFailure(photographer.listListingHistory(id, { limit: 5 }), 'FORBIDDEN');
};

const tellsANewPhotoOrder = async (setup: ListingsContractSetup) => {
  const { staff, houseWithPhotos } = await setup();
  const { id, version, photos } = await staff.getListing(await houseWithPhotos());
  const photoIds = photos.map((photo) => photo.id).reverse();
  await staff.reorderListingPhotos(id, { version, photoIds });
  const [entry] = await readHistory(staff, id);
  expect(entry).toMatchObject({ action: 'update', changes: [{ field: 'photos' }] });
};

const hasNoHistoryOfAMissingHouse = async (setup: ListingsContractSetup) => {
  const { staff } = await setup();
  const missing = '00000000-0000-7000-8000-0000000ffffe';
  await expectFailure(staff.listListingHistory(missing, { limit: 5 }), 'NOT_FOUND');
};

/** What the history of a house must tell, and to whom. */
export const itKeepsTheHistory = (setup: ListingsContractSetup) => {
  it('tells who changed the house and what, newest first', () => keepsTheHistory(setup));
  it('tells a new order of the photos', () => tellsANewPhotoOrder(setup));
  it('names the owner and the notes in the history only for those who see them', () =>
    keepsPrivatePartsOfTheHistory(setup));
  it('has no history of a house that is not there', () => hasNoHistoryOfAMissingHouse(setup));
};
