import { ROOM_PACK_CONTENT_TYPE, type TourWrite } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';
import { LISTING_ID, MEDIA_AT, mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import { sceneOf, tourOf } from '../../../../tests/support/tour-fixtures.ts';
import type { Tour } from '../domain/tour.ts';

const OWNER = staffAs('owner');
const AGENT = staffAs('agent');
const VIEWER = staffAs('viewer');

/** A house with a draft of two rooms, and their files. */
const houseWithTour = async (changes: Partial<Tour> = {}) => {
  const env = inMemoryMedia();
  const tour = tourOf(changes);
  for (const { mediaId } of tour.scenes) {
    env.store.addMedia(
      mediaOf({ id: mediaId, kind: 'panorama', contentType: ROOM_PACK_CONTENT_TYPE }),
    );
  }
  await env.store.transactions.run(async () => {
    await env.store.listings.lockForMedia(LISTING_ID);
    await env.tourStore.tours.save(tour);
  });
  return env;
};

const TILES = {
  baseUrl: 'https://media.example.com/elsewhere.jpg',
  tilesUrl: 'https://media.example.com/elsewhere',
  levels: [{ width: 4096, cols: 8, rows: 4 }],
};
const write = (scenes: Tour['scenes'] = tourOf().scenes): TourWrite => ({
  startSceneId: 'room-1',
  scenes: scenes.map(({ id, name, floor, initialView, links, hotspots }) => ({
    id,
    name,
    floor,
    initialView,
    tiles: TILES,
    links: [...links],
    hotspots: [...hotspots],
  })),
});

const status = (version: number, to: 'draft' | 'published') => ({
  listingId: LISTING_ID,
  version,
  status: to,
});

describe('saving a tour', () => {
  it('keeps the rooms their own images, whatever is sent back', async () => {
    const env = await houseWithTour();
    const input = { listingId: LISTING_ID, version: 1, tour: write() };
    const saved = await env.tours.saveTour(AGENT, input);
    expect(saved.scenes.map(({ images }) => images)).toEqual(
      tourOf().scenes.map(({ images }) => images),
    );
    expect(env.store.state.audit.at(-1)).toMatchObject({ action: 'tour.save', entity: 'tour' });
  });

  it('is refused to viewers and to photographers of other houses', async () => {
    const env = await houseWithTour();
    const input = { listingId: LISTING_ID, version: 1, tour: write() };
    for (const context of [VIEWER, staffAs('photographer')]) {
      await expect(env.tours.saveTour(context, input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('refuses an old version, and a house without a tour', async () => {
    const env = await houseWithTour({ version: 2 });
    const input = { listingId: LISTING_ID, version: 1, tour: write() };
    await expect(env.tours.saveTour(AGENT, input)).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
    });
    await expect(inMemoryMedia().tours.saveTour(AGENT, input)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('changes nothing when the audit entry cannot be written', async () => {
    const env = await houseWithTour();
    env.store.failAudit = true;
    const input = { listingId: LISTING_ID, version: 1, tour: write() };
    await expect(env.tours.saveTour(AGENT, input)).rejects.toThrow();
    expect((await env.tours.getTour(VIEWER, LISTING_ID))?.version).toBe(1);
  });
});

describe('publishing and hiding a tour', () => {
  it('is for owners and admins', async () => {
    for (const role of ['agent', 'photographer', 'viewer'] as const) {
      const env = await houseWithTour();
      const context = staffAs(role);
      env.store.addListing({ id: LISTING_ID, photographerId: context.actor.id });
      await expect(
        env.tours.changeTourStatus(context, status(1, 'published')),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    const env = await houseWithTour();
    const published = await env.tours.changeTourStatus(staffAs('admin'), status(1, 'published'));
    expect(published.published?.version).toBe(2);
  });

  it('refuses a room no door leads to', async () => {
    const env = await houseWithTour({ scenes: [sceneOf(1, { links: [] }), sceneOf(2)] });
    await expect(env.tours.changeTourStatus(OWNER, status(1, 'published'))).rejects.toMatchObject({
      rule: 'tour_not_walkable',
    });
  });

  it('writes nothing when a draft is hidden again', async () => {
    const env = await houseWithTour();
    expect((await env.tours.changeTourStatus(OWNER, status(1, 'draft'))).version).toBe(1);
    expect(env.store.state.audit).toEqual([]);
  });
});

describe('the files of rooms taken out', () => {
  const withoutSecond = () => write([sceneOf(1, { links: [] })]);

  it('stay while customers see them, and go a day after nobody does', async () => {
    const env = await houseWithTour();
    await env.tours.changeTourStatus(OWNER, status(1, 'published'));
    const input = { listingId: LISTING_ID, version: 2, tour: withoutSecond() };
    await env.tours.saveTour(AGENT, input);
    expect(env.store.file('file-2')).toBeDefined();
    expect(env.store.state.jobs).toEqual([]);
    await env.tours.changeTourStatus(OWNER, status(3, 'published'));
    expect(env.store.file('file-2')).toBeUndefined();
    expect(env.store.state.jobs).toMatchObject([{ name: 'purge', afterSeconds: 24 * 60 * 60 }]);
    expect(env.store.file('file-1')).toBeDefined();
  });

  it('go at once when customers never saw them', async () => {
    const env = await houseWithTour();
    const input = { listingId: LISTING_ID, version: 1, tour: withoutSecond() };
    await env.tours.saveTour(AGENT, input);
    expect(env.store.file('file-2')).toBeUndefined();
    expect(env.store.state.jobs).toEqual([
      expect.not.objectContaining({ afterSeconds: expect.anything() as unknown }),
    ]);
  });

  it('stay a day when the tour customers saw was hidden first', async () => {
    const env = await houseWithTour();
    await env.tours.changeTourStatus(OWNER, status(1, 'published'));
    await env.tours.changeTourStatus(OWNER, status(2, 'draft'));
    const input = { listingId: LISTING_ID, version: 3, tour: withoutSecond() };
    await env.tours.saveTour(AGENT, input);
    expect(env.store.state.jobs).toMatchObject([{ name: 'purge', afterSeconds: 24 * 60 * 60 }]);
  });

  it('stay a day also when the clock of the database is ahead of ours', async () => {
    const env = await houseWithTour();
    env.time.now = new Date(MEDIA_AT.getTime() - 5);
    await env.tours.changeTourStatus(OWNER, status(1, 'published'));
    await env.tours.changeTourStatus(OWNER, status(2, 'draft'));
    const input = { listingId: LISTING_ID, version: 3, tour: withoutSecond() };
    await env.tours.saveTour(AGENT, input);
    expect(env.store.state.jobs).toMatchObject([{ name: 'purge', afterSeconds: 24 * 60 * 60 }]);
  });

  it('stay when staff sent them one by one', async () => {
    const env = await houseWithTour();
    env.store.addMedia(mediaOf({ id: 'by-hand', kind: 'panorama' }));
    const input = { listingId: LISTING_ID, version: 1, tour: withoutSecond() };
    await env.tours.saveTour(AGENT, input);
    expect(env.store.file('file-2')).toBeUndefined();
    expect(env.store.file('by-hand')).toBeDefined();
  });
});
