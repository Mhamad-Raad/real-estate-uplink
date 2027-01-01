import {
  housePhotographersSchema,
  type ListingWrite,
  photoOrderSchema,
  priceHistoryPageSchema,
  staffListingSchema,
  type StaffListing,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { StaffApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';
import { itKeepsTheHistory } from './listing-history-contract.ts';

export type ListingsApi = Pick<
  StaffApi,
  | 'listListings'
  | 'getListing'
  | 'createListing'
  | 'saveListing'
  | 'setListingPrices'
  | 'listListingPrices'
  | 'listListingHistory'
  | 'featureListing'
  | 'unfeatureListing'
  | 'changeListingStatus'
  | 'reorderListingPhotos'
  | 'assignPhotographer'
  | 'listHousePhotographers'
  | 'listAreas'
  | 'createArea'
  | 'setAreaArchived'
>;

export type ListingsContractWorld = {
  /** Signed in as an owner, who may do every house write and sees private fields. */
  readonly staff: ListingsApi;
  /** Signed in as a viewer, who sees houses without the owner and changes none. */
  readonly viewer: ListingsApi;
  /** Signed in as an active photographer to whom no house is assigned. */
  readonly photographer: ListingsApi;
  readonly photographerId: string;
  /** The id of a house with at least two photos. */
  readonly houseWithPhotos: () => Promise<string>;
  /** A valid new house in an active neighbourhood, as the dashboard form sends it. */
  readonly write: () => ListingWrite;
  /** A fresh key for each send, as `createIdempotencyKey` makes. */
  readonly newKey: () => string;
};

/** Each test adds its own houses, so the setups may share one database. */
export type ListingsContractSetup = () => Promise<ListingsContractWorld>;

const DAY_MS = 86_400_000;

const titled = (write: ListingWrite, en: string): ListingWrite => ({
  ...write,
  title: { ...write.title, en },
});

const added = async (
  { staff, newKey }: ListingsContractWorld,
  write: ListingWrite,
): Promise<StaffListing> =>
  staffListingSchema.parse(await staff.createListing(write, { idempotencyKey: newKey() }));

const addsOncePerKey = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const idempotencyKey = newKey();
  const first = staffListingSchema.parse(await staff.createListing(house, { idempotencyKey }));
  expect(first).toMatchObject({ status: 'draft', version: 1, featured: null, photos: [] });
  expect((await staff.createListing(house, { idempotencyKey })).id).toBe(first.id);
  expect(staffListingSchema.parse(await staff.getListing(first.id))).toEqual(first);
};

const refusesAKeyForAnotherHouse = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const idempotencyKey = newKey();
  await staff.createListing(house, { idempotencyKey });
  const other = staff.createListing(titled(house, 'Another house'), { idempotencyKey });
  await expectFailure(other, 'IDEMPOTENCY_KEY_REUSED');
};

/** The house's area is archived while it is sent, and brought back before it is sent again. */
const keepsARefusalForItsKey = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const place = (await staff.listAreas({})).find(({ id }) => id === write().areaId);
  if (place === undefined) throw new Error('The new house has no area');
  const { kind, parentId } = place;
  const name = { ckb: `گەڕەکی ${newKey()}` };
  const area = await staff.createArea({
    area: { kind, parentId, name, aliases: [], centroid: null, mapView: null },
  });
  const archived = await staff.setAreaArchived(area.id, { version: 1, archived: true });
  const house = { ...write(), areaId: area.id };
  const idempotencyKey = newKey();
  const refusedByRule = async () => {
    const refused = staff.createListing(house, { idempotencyKey });
    const { details } = await expectFailure(refused, 'VALIDATION_FAILED');
    expect(details?.rule).toBe('area_archived');
  };
  await refusedByRule();
  await staff.setAreaArchived(area.id, { version: archived.version, archived: false });
  await refusedByRule();
  const other = staff.createListing(titled(house, 'Another house'), { idempotencyKey });
  await expectFailure(other, 'IDEMPOTENCY_KEY_REUSED');
  const saved = await staff.createListing(house, { idempotencyKey: newKey() });
  expect(saved).toMatchObject({ areaId: area.id, version: 1 });
};

const answersARetryWithTheHouseNow = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const idempotencyKey = newKey();
  const first = await staff.createListing(house, { idempotencyKey });
  const listing = titled(house, 'Renamed since');
  await staff.saveListing(first.id, { version: 1, listing });
  const again = await staff.createListing(house, { idempotencyKey });
  expect(again).toMatchObject({ id: first.id, version: 2, title: listing.title });
};

const savesWithTheVersionRead = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const write = world.write();
  const { id } = await added(world, write);
  expect((await staff.saveListing(id, { version: 1, listing: write })).version).toBe(1);
  const saved = await staff.saveListing(id, { version: 1, listing: titled(write, 'Saved once') });
  expect(saved).toMatchObject({ version: 2, title: { en: 'Saved once' } });
  const late = staff.saveListing(id, { version: 1, listing: titled(write, 'Too late') });
  await expectFailure(late, 'VERSION_CONFLICT');
};

const keepsThePriceHistory = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id, price: before } = await added(world, world.write());
  const price = { ...before, ours: before.ours - 100 };
  const saved = await staff.setListingPrices(id, { version: 1, price });
  expect(saved).toMatchObject({ version: 2, price: { ours: price.ours } });
  expect((await staff.setListingPrices(id, { version: 2, price })).version).toBe(2);
  const history = priceHistoryPageSchema.parse(await staff.listListingPrices(id, { limit: 50 }));
  expect(history.items[0]).toMatchObject({
    field: 'ours',
    oldValue: before.ours,
    newValue: price.ours,
    currency: before.currency,
  });
  expect(history.items.at(-1)?.oldValue).toBeNull();
};

const featuresOnlyHousesOnTheMarket = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id } = await added(world, world.write());
  const featured = { until: new Date(Date.now() + DAY_MS).toISOString(), rank: 1 };
  const refused = staff.featureListing(id, { version: 1, featured });
  const error = await expectFailure(refused, 'VALIDATION_FAILED');
  expect(error.details).toMatchObject({ rule: 'featured_not_on_market' });
  expect((await staff.unfeatureListing(id, { version: 1 })).version).toBe(1);
};

const findsAndPages = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const key = world.newKey().replace(/[^a-z0-9]/gi, '');
  const word = `contract${key.toLowerCase()}`;
  const one = await added(world, titled(world.write(), `${word} one`));
  const two = await added(world, titled(world.write(), `${word} two`));
  const byCode = await staff.listListings({ code: one.code }, { limit: 10 });
  expect(byCode.items.map(({ id }) => id)).toEqual([one.id]);
  const query = { q: word, sort: { by: 'code', order: 'desc' } } as const;
  const first = await staff.listListings(query, { limit: 1 });
  expect(first.items.map(({ id }) => id)).toEqual([two.id]);
  expect(first.nextCursor).not.toBeNull();
  const next = await staff.listListings(query, { limit: 1, cursor: first.nextCursor ?? '' });
  expect(next.items.map(({ id }) => id)).toEqual([one.id]);
  expect(next.nextCursor).toBeNull();
};

const movesAlongTheStatuses = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id } = await added(world, world.write());
  const early = staff.changeListingStatus(id, { version: 1, status: 'published' });
  await expectFailure(early, 'LISTING_STATUS_INVALID');
  const reviewed = await staff.changeListingStatus(id, { version: 1, status: 'in_review' });
  expect(reviewed).toMatchObject({ status: 'in_review', version: 2 });
  const refused = staff.changeListingStatus(id, { version: 2, status: 'published' });
  const { details } = await expectFailure(refused, 'LISTING_STATUS_INVALID');
  expect(details?.missing).toEqual(['photos', 'owner_agreement']);
};

const namesTheBrokenRule = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const nowhere = { ...write(), areaId: '00000000-0000-7000-8000-0000000fffff' };
  const lost = staff.createListing(nowhere, { idempotencyKey: newKey() });
  expect((await expectFailure(lost, 'VALIDATION_FAILED')).details?.rule).toBe('area_missing');
  await expectFailure(staff.getListing('00000000-0000-7000-8000-0000000ffffe'), 'NOT_FOUND');
};

const ordersThePhotos = async (setup: ListingsContractSetup) => {
  const { staff, houseWithPhotos } = await setup();
  const { id, version, photos } = await staff.getListing(await houseWithPhotos());
  const photoIds = photos.map((photo) => photo.id).reverse();
  const order = photoOrderSchema.parse(await staff.reorderListingPhotos(id, { version, photoIds }));
  expect(order.photos.map((photo) => photo.id)).toEqual(photoIds);
  const after = await staff.getListing(id);
  expect(after.version).toBe(order.version);
  expect(after.photos.map((photo) => photo.id)).toEqual(photoIds);
  const again = await staff.reorderListingPhotos(id, { version: order.version, photoIds });
  expect(again.version).toBe(order.version);
  await expectFailure(staff.reorderListingPhotos(id, { version, photoIds }), 'VERSION_CONFLICT');
  const partial = { version: order.version, photoIds: photoIds.slice(1) };
  const { details } = await expectFailure(
    staff.reorderListingPhotos(id, partial),
    'VALIDATION_FAILED',
  );
  expect(details?.rule).toBe('photo_order_incomplete');
};

const keepsPrivateFieldsAndWritesToEditors = async (setup: ListingsContractSetup) => {
  const world = await setup();
  await added(world, world.write());
  const { viewer } = world;
  const page = await viewer.listListings({}, { limit: 5 });
  expect(JSON.stringify(page)).not.toMatch(/"(owner|internalNotes)":/);
  const [house] = page.items;
  if (house === undefined) throw new Error('The viewer sees no house');
  expect((await viewer.getListing(house.id)).owner).toBeUndefined();
  const { id, version } = house;
  await expectFailure(viewer.saveListing(id, { version, listing: world.write() }), 'FORBIDDEN');
  await expectFailure(viewer.changeListingStatus(id, { version, status: 'archived' }), 'FORBIDDEN');
  const photoIds = house.photos.map((photo) => photo.id);
  await expectFailure(viewer.reorderListingPhotos(id, { version, photoIds }), 'FORBIDDEN');
};

const keepsPhotographersToTheirHouses = async (setup: ListingsContractSetup) => {
  const { staff, photographer, houseWithPhotos } = await setup();
  const { id, version, photos } = await staff.getListing(await houseWithPhotos());
  expect(await photographer.listListings({}, { limit: 5 })).toEqual({
    items: [],
    nextCursor: null,
  });
  await expectFailure(photographer.getListing(id), 'FORBIDDEN');
  await expectFailure(photographer.listListingPrices(id, { limit: 5 }), 'FORBIDDEN');
  const photoIds = photos.map((photo) => photo.id).reverse();
  await expectFailure(photographer.reorderListingPhotos(id, { version, photoIds }), 'FORBIDDEN');
};

const givesAPhotographerTheirHouse = async (setup: ListingsContractSetup) => {
  const { staff, photographer, photographerId, houseWithPhotos } = await setup();
  const { id, version, photos } = await staff.getListing(await houseWithPhotos());
  const request = { version, photographerId };
  const given = staffListingSchema.parse(await staff.assignPhotographer(id, request));
  expect(given).toMatchObject({ photographerId, version: version + 1 });
  const again = await staff.assignPhotographer(id, { version: given.version, photographerId });
  expect(again.version).toBe(given.version);
  await expectFailure(staff.assignPhotographer(id, request), 'VERSION_CONFLICT');

  const page = await photographer.listListings({}, { limit: 5 });
  expect(page.items.map((house) => house.id)).toEqual([id]);
  const seen = await photographer.getListing(id);
  expect(seen.owner).toBeUndefined();
  await photographer.listListingPrices(id, { limit: 5 });
  const photoIds = photos.map((photo) => photo.id).reverse();
  const order = await photographer.reorderListingPhotos(id, { version: given.version, photoIds });
  expect(order.photos.map((photo) => photo.id)).toEqual(photoIds);
  const own = { version: order.version, photographerId: null };
  await expectFailure(photographer.assignPhotographer(id, own), 'FORBIDDEN');
  await expectFailure(
    photographer.changeListingStatus(id, { version: order.version, status: 'archived' }),
    'FORBIDDEN',
  );

  expect((await staff.assignPhotographer(id, own)).photographerId).toBeNull();
  await expectFailure(photographer.getListing(id), 'FORBIDDEN');
  expect((await photographer.listListings({}, { limit: 5 })).items).toEqual([]);
};

const offersOnlyActivePhotographers = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff, viewer, photographer, photographerId } = world;
  const { id, createdBy } = await added(world, world.write());
  const choices = housePhotographersSchema.parse(await staff.listHousePhotographers(id));
  expect(choices.every(({ isAvailable }) => isAvailable)).toBe(true);
  expect(choices.map((choice) => choice.id)).toContain(photographerId);
  expect(choices.map((choice) => choice.id)).not.toContain(createdBy);
  expect(await viewer.listHousePhotographers(id)).toEqual([]);
  await expectFailure(photographer.listHousePhotographers(id), 'FORBIDDEN');
  const refused = staff.assignPhotographer(id, { version: 1, photographerId: createdBy });
  const { details } = await expectFailure(refused, 'VALIDATION_FAILED');
  expect(details?.rule).toBe('photographer_unavailable');
  await expectFailure(viewer.assignPhotographer(id, { version: 1, photographerId }), 'FORBIDDEN');
};

/** What every adapter of the staff house calls must do, the same way the API does. */
export const describeStaffListingsContract = (adapter: string, setup: ListingsContractSetup) => {
  describe(`${adapter}: staff listings contract`, () => {
    it('adds a draft once per key, with its code, and reads it back', () => addsOncePerKey(setup));
    it('refuses a key that was sent with another house', () => refusesAKeyForAnotherHouse(setup));
    it('keeps a refusal for its key, so the same house needs a new key once the cause is fixed', () =>
      keepsARefusalForItsKey(setup));
    it('answers a retried key with the house as it is now', () =>
      answersARetryWithTheHouseNow(setup));
    it('saves nothing for a save that changes nothing, and refuses an old version', () =>
      savesWithTheVersionRead(setup));
    it('keeps every price change in the history, newest first', () => keepsThePriceHistory(setup));
    itKeepsTheHistory(setup);
    it('gives a Featured place only to a house on the market', () =>
      featuresOnlyHousesOnTheMarket(setup));
    it('finds a house by its code or a title word, and pages with a cursor', () =>
      findsAndPages(setup));
    it('moves a house along its statuses, and says what publishing still needs', () =>
      movesAlongTheStatuses(setup));
    it('names the rule a write broke, and a house that is not there', () =>
      namesTheBrokenRule(setup));
    it('puts every photo in a new order, once, at the version read', () => ordersThePhotos(setup));
    it('shows a viewer no private field and refuses their writes', () =>
      keepsPrivateFieldsAndWritesToEditors(setup));
    it('shows a photographer only the houses assigned to them', () =>
      keepsPhotographersToTheirHouses(setup));
    it('gives a photographer the house they are assigned to, until they are taken off it', () =>
      givesAPhotographerTheirHouse(setup));
    it('offers only active photographers for a house, to those who assign them', () =>
      offersOnlyActivePhotographers(setup));
  });
};
