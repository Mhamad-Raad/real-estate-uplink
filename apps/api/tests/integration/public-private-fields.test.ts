import {
  appConfigSchema,
  areaSchema,
  isInBbox,
  listingCardSchema,
  listingDetailSchema,
  type ListingWrite,
  mapPinSchema,
  pageSchema,
  tourSchema,
} from '@uplink/contracts';
import { listings, media } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CITY_ID, NEIGHBOURHOOD_ID } from '../support/area-fixtures.ts';
import { createDrizzleTourRepository } from '../../src/modules/tours/infrastructure/drizzle-tour-repository.ts';
import { publish as publishTour } from '../../src/modules/tours/domain/tour.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { imagesOf, sceneOf } from '../support/tour-fixtures.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { ADMIN, AGENT, PHOTOGRAPHER } from '../support/route-database.ts';

// Every public endpoint, asked about houses full of things customers must never see. A new public
// route fails the first test until it is added to `ENDPOINTS`.

const database = await listingDatabase('public_private_fields');
const { db, useCases, addPhoto, send } = database;
afterAll(database.close);

const EXACT = { lat: 35.567337, lng: 45.437391 };
const PRIVATE = {
  ownerName: 'Secret Owner Karwan',
  phoneDigits: '7509876543',
  notes: 'Secret note: the owner is abroad',
  street: 'Secret Street 14',
  lat: '35.5673',
  lng: '45.4373',
  photographerName: `Sample ${PHOTOGRAPHER.role}`,
  draftRoom: 'Secret draft room',
  folderRoom: 'secret-folder-node',
  infoText: 'Secret text of an info point',
};

const write = (overrides: Partial<ListingWrite> = {}): ListingWrite =>
  houseIn(uniqueWord(), {
    owner: { name: PRIVATE.ownerName, phone: `+964${PRIVATE.phoneDigits}` },
    internalNotes: PRIVATE.notes,
    address: { ckb: PRIVATE.street, en: PRIVATE.street },
    location: EXACT,
    locationPrecision: 'approximate',
    ...overrides,
  });

const addAgreement = async (listingId: string) => {
  const [row] = await db
    .insert(media)
    .values({
      listingId,
      kind: 'document',
      storageKey: `agreements/${uniqueWord()}`,
      status: 'ready',
    })
    .returning({ id: media.id });
  if (row === undefined) throw new Error('No agreement row');
  await db
    .update(listings)
    .set({ ownerAgreementMediaId: row.id })
    .where(eq(listings.id, listingId));
  return row.id;
};

const versionOf = database.versionOf;
const move = async (id: string, status: 'in_review' | 'published' | 'sold' | 'archived') =>
  useCases.changeListingStatus(as(ADMIN), { id, version: await versionOf(id), status });

const review = async (overrides?: Partial<ListingWrite>) => {
  const house = await useCases.createListing(as(AGENT), write(overrides));
  for (let n = 0; n < 5; n += 1) await addPhoto(house.id);
  const agreementId = await addAgreement(house.id);
  await useCases.assignPhotographer(as(AGENT), {
    id: house.id,
    version: await versionOf(house.id),
    photographerId: PHOTOGRAPHER.id,
  });
  await move(house.id, 'in_review');
  return { ...house, agreementId };
};

/** A tour customers see, with a draft that has moved on. Its room is named by the house's code. */
const addTour = async (listingId: string, code: string) => {
  const { transactions, executor, snapshot } = createDrizzleTransactions(db);
  const repository = createDrizzleTourRepository(executor, snapshot);
  const file: typeof media.$inferInsert = {
    listingId,
    kind: 'panorama',
    storageKey: `tours/${code}`,
    status: 'ready',
    variants: [{ width: 2048, key: `public/media/${code}/base.jpg` }],
    tiles: imagesOf(code).tiles,
  };
  const [row] = await db.insert(media).values(file).returning({ id: media.id });
  if (row === undefined) throw new Error('No room file');
  const room = sceneOf(1, {
    mediaId: row.id,
    sourceRoomId: PRIVATE.folderRoom,
    name: { ckb: code },
    links: [],
    hotspots: [
      { id: 'oven', yaw: 0, pitch: 0, title: { ckb: 'فڕن' }, body: { ckb: PRIVATE.infoText } },
    ],
  });
  await transactions.run(async () => {
    const draft = await repository.create(listingId, { startSceneId: 'room-1', scenes: [room] });
    const live = await repository.save(publishTour(draft, true, new Date()));
    const renamed = live.scenes.map((scene) => ({ ...scene, name: { ckb: PRIVATE.draftRoom } }));
    await repository.save({ ...live, version: live.version + 1, scenes: renamed });
  });
};

const publish = async (overrides?: Partial<ListingWrite>) => {
  const house = await review(overrides);
  await move(house.id, 'published');
  return house;
};

let hidden: Awaited<ReturnType<typeof publish>>;
let shown: Awaited<ReturnType<typeof publish>>;
let privatePhotoId = '';
beforeAll(async () => {
  hidden = await publish();
  shown = await publish({
    locationPrecision: 'exact',
    location: { lat: 35.59, lng: 45.41 },
    address: { ckb: 'شەقامی گشتی' },
  });
  await addTour(hidden.id, hidden.code);
  privatePhotoId = await addPhoto(hidden.id);
  await db.update(media).set({ isPrivate: true }).where(eq(media.id, privatePhotoId));
});

const city = `cityId=${CITY_ID}`;
const cards = pageSchema(listingCardSchema);
type Endpoint = {
  readonly route: string;
  readonly path: () => string;
  readonly schema: z.ZodType;
  /** Its answer must hold the hidden house, or the test proves nothing. */
  readonly holdsHidden: boolean;
};
const ENDPOINTS: readonly Endpoint[] = [
  {
    route: '/v1/public/app-config',
    path: () => '/v1/public/app-config',
    schema: appConfigSchema,
    holdsHidden: false,
  },
  {
    route: '/v1/public/areas',
    path: () => `/v1/public/areas?${city}`,
    schema: z.array(areaSchema),
    holdsHidden: false,
  },
  {
    route: '/v1/public/listings',
    path: () => `/v1/public/listings?${city}`,
    schema: cards,
    holdsHidden: true,
  },
  {
    route: '/v1/public/map-pins',
    path: () => `/v1/public/map-pins?${city}`,
    schema: z.array(mapPinSchema),
    holdsHidden: true,
  },
  {
    route: '/v1/public/listings/{code}',
    path: () => `/v1/public/listings/${hidden.code}`,
    schema: listingDetailSchema,
    holdsHidden: true,
  },
  {
    route: '/v1/public/listings/{code}/tour',
    path: () => `/v1/public/listings/${hidden.code}/tour?locale=ckb`,
    schema: tourSchema,
    holdsHidden: true,
  },
  {
    route: '/v1/public/listings/{code}/similar',
    path: () => `/v1/public/listings/${shown.code}/similar`,
    schema: z.array(listingCardSchema),
    holdsHidden: true,
  },
];

const FIELD_NAMES =
  /"(owner|ownerName|ownerPhone|phone|internalNotes|notes|ownerAgreementMediaId|photographer|photographers|photographerId|createdBy|updatedBy|updatedAt|version|priceUsdCents|searchText|publicLocation|featured|storageKey|key|baseKey|mediaId|sourceRoomId|isNameByStaff|body)"/;

const expectNothingPrivate = (text: string) => {
  for (const value of Object.values(PRIVATE)) expect(text).not.toContain(value);
  for (const id of [hidden.agreementId, privatePhotoId, AGENT.id, ADMIN.id, PHOTOGRAPHER.id]) {
    expect(text).not.toContain(id);
  }
};

const search = async (path: string) => {
  const res = await send('GET', path);
  expect(res.status).toBe(200);
  return (await res.json()) as { items: { code: string }[]; nextCursor: string | null };
};
const pinsIn = async (box: string) => {
  const res = await send('GET', `/v1/public/map-pins?${city}&bbox=${box}`);
  return z.array(mapPinSchema).parse(await res.json());
};
const detailOf = async (code: string) =>
  listingDetailSchema.parse(await (await send('GET', `/v1/public/listings/${code}`)).json());

describe('private fields on the public endpoints', () => {
  it('are tested on every public route there is', async () => {
    const document = (await (await send('GET', '/v1/docs')).json()) as { paths: object };
    const routes = Object.keys(document.paths).filter((path) => path.startsWith('/v1/public/'));
    expect(routes.sort()).toEqual(ENDPOINTS.map(({ route }) => route).sort());
  });

  it.each(ENDPOINTS.map((endpoint) => [endpoint.route, endpoint] as const))(
    'never appear in %s',
    async (route, { path, schema, holdsHidden }) => {
      const res = await send('GET', path());
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text.includes(hidden.code)).toBe(holdsHidden);
      // Our own contact numbers are in the app config on purpose.
      if (route !== '/v1/public/app-config') expect(text).not.toMatch(FIELD_NAMES);
      expectNothingPrivate(text);
      expectNothingPrivate(JSON.stringify([...res.headers]));
      expect(schema.safeParse(JSON.parse(text)).error).toBeUndefined();
    },
  );

  it.each(['newest', 'price_asc', 'price_desc', 'hot'])(
    'never appear in a cursor of %s',
    async (sort) => {
      const { nextCursor } = await search(`/v1/public/listings?${city}&limit=1&sort=${sort}`);
      const position = Buffer.from(nextCursor ?? '', 'base64url').toString('utf8');
      expect(Object.keys(JSON.parse(position) as object).sort()).toEqual([
        'code',
        'list',
        'publishedAt',
        'sortValue',
      ]);
      expectNothingPrivate(position);
    },
  );

  it.each([PRIVATE.ownerName, PRIVATE.phoneDigits, 'Secret', 'abroad', 'street'])(
    'are not found by searching for %s',
    async (q) => {
      expect(
        (await search(`/v1/public/listings?${city}&q=${encodeURIComponent(q)}`)).items,
      ).toEqual([]);
    },
  );
});

describe('the exact place of a hidden house', () => {
  it('is not where boxes that shrink around it end up', async () => {
    let [west, east] = [45, 46];
    for (let step = 0; step < 24; step += 1) {
      const middle = (west + east) / 2;
      const pins = await pinsIn([west, 35, middle, 36].join(','));
      if (pins.some(({ code }) => code === hidden.code)) east = middle;
      else west = middle;
    }
    const { location } = await detailOf(hidden.code);
    expect(west).toBeCloseTo(location.point.lng, 5);
    expect(Math.abs(west - EXACT.lng)).toBeGreaterThan(1e-4);
  });

  it('stays the same point while the house moves within its cell', async () => {
    const before = await detailOf(hidden.code);
    const version = await versionOf(hidden.id);
    const moved = { ...write(), location: { lat: EXACT.lat + 0.00002, lng: EXACT.lng - 0.00002 } };
    await useCases.updateListing(as(ADMIN), { id: hidden.id, version, listing: moved });
    expect((await detailOf(hidden.code)).location).toEqual(before.location);
  });

  it('is shown, with the address, only when staff say so', async () => {
    const detail = await detailOf(shown.code);
    expect(detail.location).toEqual({ precision: 'exact', point: { lat: 35.59, lng: 45.41 } });
    expect(detail.address).toEqual({ ckb: 'شەقامی گشتی' });
    const edge = '45.41,35.59,45.5,35.6';
    expect((await pinsIn(edge)).map(({ code }) => code)).toContain(shown.code);
    expect(
      isInBbox(detail.location.point, { west: 45.41, south: 35.59, east: 45.5, north: 35.6 }),
    ).toBe(true);
  });
});

describe('who customers can see', () => {
  const statusOf = async (code: string) =>
    (await send('GET', `/v1/public/listings/${code}`)).status;
  const isListed = async (code: string) => {
    const { items } = await search(`/v1/public/listings?${city}&q=${code}`);
    const pins = await pinsIn('45,35,46,36');
    const inPins = pins.some((pin) => pin.code === code);
    expect(items.some((item) => item.code === code)).toBe(inPins);
    return inPins;
  };

  it('is a house from the moment it is published until it is archived', async () => {
    const house = await review({ areaId: NEIGHBOURHOOD_ID });
    expect([await statusOf(house.code), await isListed(house.code)]).toEqual([404, false]);
    await addTour(house.id, house.code);
    const tourPath = `/v1/public/listings/${house.code}/tour?locale=en`;
    expect((await send('GET', tourPath)).status).toBe(404);
    await move(house.id, 'published');
    expect([await statusOf(house.code), await isListed(house.code)]).toEqual([200, true]);
    expect((await send('GET', tourPath)).status).toBe(200);
    await move(house.id, 'sold');
    expect((await detailOf(house.code)).status).toBe('sold');
    expect(await isListed(house.code)).toBe(true);
    await move(house.id, 'archived');
    expect([await statusOf(house.code), await isListed(house.code)]).toEqual([404, false]);
    expect((await send('GET', `/v1/public/listings/${house.code}/similar`)).status).toBe(404);
    expect((await send('GET', tourPath)).status).toBe(404);
  });

  it('is not a deleted house', async () => {
    const house = await publish();
    await db.update(listings).set({ deletedAt: new Date() }).where(eq(listings.id, house.id));
    expect([await statusOf(house.code), await isListed(house.code)]).toEqual([404, false]);
  });

  it('is not a house whose photos are all gone, private or not ready', async () => {
    const house = await publish();
    await db.update(media).set({ isPrivate: true }).where(eq(media.listingId, house.id));
    expect([await statusOf(house.code), await isListed(house.code)]).toEqual([404, false]);
    await addPhoto(house.id, 'processing');
    expect(await isListed(house.code)).toBe(false);
    const cover = await addPhoto(house.id);
    expect((await detailOf(house.code)).photos.map(({ id }) => id)).toEqual([cover]);
    expect(await isListed(house.code)).toBe(true);
    const { items } = await search(`/v1/public/listings?${city}&q=${house.code}`);
    expect(items[0]).toMatchObject({ coverPhoto: { id: cover } });
  });
});
