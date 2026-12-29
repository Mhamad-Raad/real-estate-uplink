import { listingDetailSchema, tourSchema } from '@uplink/contracts';
import {
  SAMPLE_EPOCH,
  privatePhotoUrl,
  privateSampleHouseSchema,
  sampleAreaId,
} from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { createSampleApi } from '../src/sample/index.ts';

const MEDIA = 'http://127.0.0.1:8790/private/house-1';

/** A made-up private house, as the loader would give it. */
const house = privateSampleHouseSchema.parse({
  key: 'house-1',
  facts: {
    area: 'ankawa',
    propertyType: 'apartment',
    price: {
      currency: 'IQD',
      official: 1_500_000,
      ours: 1_400_000,
      terms: { kind: 'rent', period: 'monthly' },
    },
    facts: { bedrooms: 2, bathrooms: 1, sizeM2: 120, floorNumber: 3, furnished: false },
    features: ['elevator'],
    title: { ckb: 'شوقەی نموونە', en: 'Test flat' },
    description: { ckb: 'تەنها بۆ تاقیکردنەوە.', en: 'Only for tests.' },
    owner: { name: 'Hidden Owner', phone: '+9647500000998' },
  },
  tour: {
    startSceneId: 'room-1',
    scenes: [
      {
        id: 'room-1',
        name: { ckb: 'Hall', en: 'Hall' },
        floor: 0,
        initialView: { yaw: 0, pitch: 0 },
        tiles: {
          baseUrl: `${MEDIA}/rooms/room-1/base.jpg`,
          tilesUrl: `${MEDIA}/rooms/room-1/tiles`,
          levels: [{ width: 4096, cols: 8, rows: 4 }],
        },
        links: [],
        hotspots: [],
      },
    ],
  },
  photos: [
    {
      id: '0570eaf5-6cd5-4849-945a-1f74c55a7629',
      width: 1600,
      height: 1067,
      placeholder: null,
      variants: [{ width: 1600, url: privatePhotoUrl('house-1', 'photo-1.jpg') }],
    },
  ],
});

const api = () => createSampleApi({ now: () => SAMPLE_EPOCH, privateHouses: [house] });
const erbil = sampleAreaId('erbil');

const expectNoOwner = (answer: unknown, listingId?: string) => {
  const shown = JSON.stringify(answer);
  if (listingId !== undefined) expect(shown).toContain(listingId);
  expect(shown).not.toContain('Hidden Owner');
  expect(shown).not.toContain('+9647500000998');
  expect(shown).not.toContain('9647500000998');
};

describe('sample API with private houses', () => {
  it('shows the house to customers without its owner', async () => {
    const detail = listingDetailSchema.parse(await api().public.getListing('UPL-0101'));
    expect(detail.code).toBe('UPL-0101');
    const shown = JSON.stringify(detail);
    expect(shown).not.toContain('Hidden Owner');
    expect(shown).not.toContain('+9647500000998');
  });

  it('keeps the owner out of the list, search, map pins and home sections', async () => {
    const sample = api();
    const { id } = await sample.public.getListing('UPL-0101');
    expectNoOwner(await sample.public.searchListings({ cityId: erbil }, { limit: 50 }), id);
    expectNoOwner(await sample.public.searchListings({ cityId: erbil, q: 'Test flat' }, {}), id);
    expectNoOwner(await sample.public.listMapPins({ cityId: erbil }), id);
    expectNoOwner(await sample.public.getHome(erbil), id);
    expectNoOwner(await sample.public.listSimilar('UPL-0101'));
  });

  it('serves its tour to customers and to staff', async () => {
    const sample = api();
    const tour = tourSchema.parse(await sample.public.getTour('UPL-0101', 'en'));
    expect(tour.scenes[0]?.tiles.baseUrl).toBe(`${MEDIA}/rooms/room-1/base.jpg`);
    const listing = await sample.staff.getListing((await sample.public.getListing('UPL-0101')).id);
    expect(listing.owner?.name).toBe('Hidden Owner');
    expect((await sample.staff.getTour(listing.id))?.scenes).toHaveLength(1);
  });
});
