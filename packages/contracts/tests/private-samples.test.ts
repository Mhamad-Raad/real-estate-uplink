import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type PrivateHouseFacts,
  SAMPLE_EPOCH,
  createSamples,
  privatePhotoPath,
  privatePhotoUrl,
} from '../src/samples/index.ts';
import { loadPrivateHouses } from '../src/samples/private-files.ts';
import { staffListingSchema, staffTourSchema, toListingDetail } from '../src/index.ts';

const MEDIA = 'http://127.0.0.1:8790/private';

/** Made-up details; nothing here comes from a real house. */
const facts = (overrides: Partial<PrivateHouseFacts> = {}): PrivateHouseFacts => ({
  area: 'sarchnar',
  propertyType: 'house',
  price: { currency: 'USD', official: 10_000_000, ours: 9_500_000, terms: { kind: 'cash' } },
  facts: { bedrooms: 3, bathrooms: 2, sizeM2: 200, landM2: 180, floors: 2, furnished: true },
  features: ['garden'],
  title: { ckb: 'خانووی نموونە', en: 'Test house' },
  description: { ckb: 'تەنها بۆ تاقیکردنەوە.', en: 'Only for tests.' },
  owner: { name: 'Test Owner', phone: '+9647500000999' },
  ...overrides,
});

const tiles = (id: string) => ({
  baseUrl: `https://old.example.com/${id}/base.jpg`,
  tilesUrl: `https://old.example.com/${id}/tiles`,
  levels: [{ width: 4096, cols: 8, rows: 4 }],
});

const tour = {
  startSceneId: 'room-1',
  scenes: ['room-1', 'room-2'].map((id, index) => ({
    id,
    name: { ckb: `Room ${String(index + 1)}`, en: `Room ${String(index + 1)}` },
    floor: 0,
    initialView: { yaw: 1, pitch: 0 },
    tiles: tiles(id),
    links: [{ to: index === 0 ? 'room-2' : 'room-1', yaw: 2, pitch: -0.2 }],
    hotspots: [],
  })),
};

const photos = { photos: [{ file: 'photo-1.jpg', width: 1600, height: 1067 }] };

let folder = '';

const writeHouse = async (
  key: string,
  houseFacts: unknown = facts(),
  photoList: unknown = photos,
) => {
  const house = join(folder, key);
  await mkdir(join(house, 'photos'), { recursive: true });
  await writeFile(join(house, 'facts.json'), JSON.stringify(houseFacts));
  await writeFile(join(house, 'tour.json'), JSON.stringify(tour));
  await writeFile(join(house, 'photos', 'photos.json'), JSON.stringify(photoList));
};

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'private-samples-'));
  await writeHouse('house-10', facts({ area: 'ankawa' }));
  await writeHouse('house-2');
  await mkdir(join(folder, 'notes'));
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe('loadPrivateHouses', () => {
  it('reads every house folder in number order and nothing else', () => {
    const houses = loadPrivateHouses(folder, { tourMediaUrl: MEDIA });
    expect(houses.map(({ key }) => key)).toEqual(['house-2', 'house-10']);
  });

  it('serves rooms from the given address and keeps photos on the sample host', () => {
    const [house] = loadPrivateHouses(folder, { tourMediaUrl: `${MEDIA}/` });
    expect(house?.tour.scenes[1]?.tiles).toMatchObject({
      baseUrl: `${MEDIA}/house-2/rooms/room-2/base.jpg`,
      tilesUrl: `${MEDIA}/house-2/rooms/room-2/tiles`,
    });
    expect(house?.photos[0]?.variants).toEqual([
      { width: 1600, url: 'https://samples.uplink.invalid/private/house-2/photos/photo-1.jpg' },
    ]);
  });

  it('refuses a relative folder and a folder inside the repo', () => {
    expect(() => loadPrivateHouses('samples', { tourMediaUrl: MEDIA })).toThrow(/absolute/);
    const inRepo = join(import.meta.dirname, 'private-houses');
    expect(() => loadPrivateHouses(inRepo, { tourMediaUrl: MEDIA })).toThrow(/outside the repo/);
  });

  it('refuses details that break the price rules, and photo files with other names', async () => {
    const broken = await mkdtemp(join(tmpdir(), 'private-samples-'));
    const previous = folder;
    folder = broken;
    try {
      const price = { currency: 'USD', official: 100, ours: 200, terms: { kind: 'cash' } };
      await writeHouse('house-1', { ...facts(), price });
      expect(() => loadPrivateHouses(broken, { tourMediaUrl: MEDIA })).toThrow(/official/);
      await writeHouse('house-1', facts(), { photos: [{ file: '../x.jpg', width: 1, height: 1 }] });
      expect(() => loadPrivateHouses(broken, { tourMediaUrl: MEDIA })).toThrow();
    } finally {
      folder = previous;
      await rm(broken, { recursive: true, force: true });
    }
  });
});

describe('createSamples with private houses', () => {
  const houses = () => loadPrivateHouses(folder, { tourMediaUrl: MEDIA });

  it('changes nothing without them', () => {
    expect(createSamples(SAMPLE_EPOCH, { privateHouses: [] })).toEqual(createSamples(SAMPLE_EPOCH));
  });

  it('adds each house as a published listing with its tour, from UPL-0101', () => {
    const samples = createSamples(SAMPLE_EPOCH, { privateHouses: houses() });
    const added = samples.listings.slice(-2);
    expect(added.map(({ code }) => code)).toEqual(['UPL-0101', 'UPL-0102']);
    const codes = samples.listings.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const listing of added) {
      expect(staffListingSchema.safeParse(listing).success).toBe(true);
      const listingTour = samples.tours.find(({ id }) => id === listing.tourId);
      expect(staffTourSchema.safeParse(listingTour).success).toBe(true);
      expect(listingTour).toMatchObject({ listingId: listing.id, status: 'published' });
    }
  });

  it('keeps the made-up owner out of what customers see', () => {
    const samples = createSamples(SAMPLE_EPOCH, { privateHouses: houses() });
    const listing = samples.listings.at(-1);
    if (!listing) throw new Error('A private house was added.');
    const context = {
      areas: new Map(samples.areas.map((area) => [area.id, area])),
      now: SAMPLE_EPOCH,
      tourSceneCounts: new Map(samples.tours.map((item) => [item.id, item.scenes.length])),
    };
    const shown = JSON.stringify(toListingDetail(listing, context));
    expect(shown).not.toContain('Test Owner');
    expect(shown).not.toContain('+9647500000999');
  });

  it('refuses a house in an area the samples do not have', () => {
    const [house] = houses();
    if (!house) throw new Error('A private house was read.');
    const lost = { ...house, facts: { ...house.facts, area: 'nowhere' } };
    expect(() => createSamples(SAMPLE_EPOCH, { privateHouses: [lost] })).toThrow(/nowhere/);
  });
});

describe('privatePhotoPath', () => {
  it('reads back the path of a private photo and nothing else', () => {
    expect(privatePhotoPath(privatePhotoUrl('house-1', 'photo-3.jpg'))).toBe(
      'house-1/photos/photo-3.jpg',
    );
    expect(privatePhotoPath('https://samples.uplink.invalid/private/house-1/../x.jpg')).toBe(
      undefined,
    );
    expect(privatePhotoPath('https://samples.uplink.invalid/photos/house-1.jpg')).toBe(undefined);
  });
});
