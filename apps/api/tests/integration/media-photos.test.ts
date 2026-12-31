import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUseCases } from '../../src/app.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import { addHouse } from '../support/media-database.ts';
import { mediaWriterDatabase } from '../support/media-writers.ts';

let env: Awaited<ReturnType<typeof mediaWriterDatabase>>;

beforeAll(async () => {
  env = await mediaWriterDatabase('media_photos');
});

afterAll(async () => {
  await env.close();
});

/** The house as the listings module reads it, for its page and for publishing. */
const readHouse = async (id: string) => {
  const { getListing } = createUseCases(env.db, systemClock, env.fileUseCases).listings;
  const { listing, photos } = await getListing(env.context, id);
  return { version: listing.version, counted: listing.photoIds, shown: photos.map((p) => p.id) };
};

/** A photo as the worker leaves it. */
const ready = (sortOrder: number) => ({
  status: 'ready' as const,
  sortOrder,
  width: 1200,
  height: 800,
  variants: [{ width: 480, key: 'public/media/sample/480.jpg' }],
});

describe('the photos of a house', () => {
  it('are the same ones for the media and listings modules, in the same order', async () => {
    const house = await addHouse(env.db);
    const a = await env.addFile(house, ready(0));
    const hidden = await env.addFile(house, { ...ready(1), isPrivate: true });
    const b = await env.addFile(house, ready(2));
    const processing = await env.addFile(house, { status: 'processing', sortOrder: 3 });
    await env.addFile(house, { ...ready(4), kind: 'panorama' });

    const before = await readHouse(house);
    expect(before.shown).toEqual([a.id, b.id]);
    const order = { listingId: house, version: before.version };
    for (const extra of [hidden.id, processing.id]) {
      await expect(
        env.useCases.reorderPhotos(env.context, { ...order, photoIds: [b.id, a.id, extra] }),
      ).rejects.toMatchObject({ details: { rule: 'photo_order_incomplete' } });
    }
    const reordered = await env.useCases.reorderPhotos(env.context, {
      ...order,
      photoIds: [b.id, a.id],
    });
    expect(reordered.photos.map(({ id }) => id)).toEqual([b.id, a.id]);
    // The version the trigger left is the one the next house write must send.
    expect(await readHouse(house)).toEqual({
      version: reordered.version,
      counted: [b.id, a.id],
      shown: [b.id, a.id],
    });
    expect(reordered.version).toBeGreaterThan(before.version);
  });

  it('keep the publish minimum when a private one is ready too', async () => {
    const house = await addHouse(env.db, { status: 'published', publishedAt: new Date() });
    const photos: string[] = [];
    for (const order of [0, 1, 2, 3, 4]) photos.push((await env.addFile(house, ready(order))).id);
    const hidden = await env.addFile(house, { ...ready(5), isPrivate: true });
    await expect(env.useCases.removeMedia(env.context, photos[0] ?? '')).rejects.toMatchObject({
      details: { rule: 'photos_below_minimum' },
    });
    await env.useCases.removeMedia(env.context, hidden.id);
    expect((await readHouse(house)).counted).toEqual(photos);
  });
});
