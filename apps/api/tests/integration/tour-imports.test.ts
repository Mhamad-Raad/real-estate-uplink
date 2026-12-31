import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { auditLog, media, tourImportRooms, tourImports } from '@uplink/db';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MediaRuleError } from '../../src/modules/media/domain/media-errors.ts';
import { TourRuleError } from '../../src/modules/tours/domain/tour-errors.ts';
import { NotFoundError, VersionConflictError } from '../../src/shared/kernel/errors.ts';
import { addHouse } from '../support/media-database.ts';
import { bodyOf } from '../support/media-use-cases.ts';
import { mediaWriterDatabase } from '../support/media-writers.ts';

// Tours and their imports on real rows, locks and jobs; only the stored files are in memory.

let env: Awaited<ReturnType<typeof mediaWriterDatabase>>;
beforeAll(async () => {
  env = await mediaWriterDatabase('tour_imports');
});
afterAll(async () => {
  await env.close();
});

const PACK = bodyOf([...new TextEncoder().encode('UPLROOM1')]);
const OTHER_XML = FIXTURE_XML.replace('start="node2"', 'start="node5"');
const use = () => env.fileUseCases.tours;
const start = (listingId: string, panoXml = FIXTURE_XML) =>
  use().startTourImport(env.context, { listingId, panoXml });

const send = async (importId: string, roomId: string) => {
  const input = { importId, roomId, bytes: PACK.byteLength };
  const { media: file } = await use().sendRoom(env.context, input);
  const uploadId = file.uploadId ?? '';
  env.storage.sendParts(uploadId, [{ number: 1, size: PACK.byteLength }]);
  await env.useCases.completeUpload(env.context, file.id);
  const stored = { body: PACK, contentType: ROOM_PACK_CONTENT_TYPE };
  env.files.privateObjects.set(file.storageKey, stored);
  return file.id;
};

/** Every room of the folder sent, none processed. */
const sentHouse = async (listingId: string, panoXml = FIXTURE_XML) => {
  const { tourImport } = await start(listingId, panoXml);
  const files: string[] = [];
  for (const { id } of tourImport.rooms) files.push(await send(tourImport.id, id));
  return { importId: tourImport.id, files };
};
const importTour = async (listingId: string, panoXml = FIXTURE_XML) => {
  const { files } = await sentHouse(listingId, panoXml);
  for (const id of files) await env.worker.processMedia(id);
  return files;
};
const tourOf = async (listingId: string) => {
  const tour = await use().getTour(env.context, listingId);
  if (tour === null) throw new Error('No tour');
  return tour;
};
const publish = async (listingId: string) => {
  const { version } = await tourOf(listingId);
  return use().changeTourStatus(env.context, { listingId, version, status: 'published' });
};
const roomFiles = (listingId: string) =>
  env.db.$count(media, and(eq(media.listingId, listingId), eq(media.kind, 'panorama')));

describe('importing a tour', () => {
  it('builds it once when the last two rooms get ready together', async () => {
    const listingId = await addHouse(env.db);
    const { importId, files } = await sentHouse(listingId);
    await Promise.all(files.map((id) => env.worker.processMedia(id)));
    expect((await tourOf(listingId)).version).toBe(1);
    const finished = and(
      eq(auditLog.entityId, importId),
      eq(auditLog.action, 'tour.import.finish'),
    );
    expect(await env.db.$count(auditLog, finished)).toBe(1);
    expect(await env.db.$count(tourImportRooms, eq(tourImportRooms.importId, importId))).toBe(0);
  });

  it('starts one import when two computers start the same folder at once', async () => {
    const listingId = await addHouse(env.db);
    const [one, two] = await Promise.all([start(listingId), start(listingId)]);
    expect(one.tourImport.id).toBe(two.tourImport.id);
    expect(await env.db.$count(tourImports, eq(tourImports.listingId, listingId))).toBe(1);
  });

  it('waits for a room again when its sending was abandoned', async () => {
    const listingId = await addHouse(env.db);
    const { tourImport } = await start(listingId);
    const [room] = tourImport.rooms;
    const input = { importId: tourImport.id, roomId: room?.id ?? '', bytes: 100 };
    const { media: file } = await use().sendRoom(env.context, input);
    const createdAt = new Date('2020-01-01T00:00:00Z');
    await env.db.update(media).set({ createdAt }).where(eq(media.id, file.id));
    await env.worker.pruneAbandonedUploads();
    const again = await use().getTourImport(env.context, listingId);
    expect(again?.rooms[0]?.file).toBeNull();
  });

  it('ends when nothing arrived for a day, and leaves a newer one alone', async () => {
    const [idle, busy] = [await addHouse(env.db), await addHouse(env.db)];
    const { importId } = await sentHouse(idle);
    await start(busy);
    const updatedAt = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await env.db.update(tourImports).set({ updatedAt }).where(eq(tourImports.id, importId));
    expect(await env.worker.expireTourImports()).toBe(1);
    expect((await use().getTourImport(env.context, idle))?.status).toBe('expired');
    expect((await use().getTourImport(env.context, busy))?.status).toBe('running');
    expect(await roomFiles(idle)).toBe(0);
  });
});

describe('a published tour', () => {
  it('keeps its files while a newer folder replaces the draft, until that is published', async () => {
    const listingId = await addHouse(env.db);
    const first = await importTour(listingId);
    const { published } = await publish(listingId);
    const second = await importTour(listingId, OTHER_XML);
    const replaced = await tourOf(listingId);
    expect(replaced.published).toEqual(published);
    expect(replaced.scenes.map(({ mediaId }) => mediaId).sort()).toEqual([...second].sort());
    expect(await roomFiles(listingId)).toBe(4);
    // Only customers see this room now: it cannot be removed by hand either.
    await expect(env.useCases.removeMedia(env.context, first[0] ?? '')).rejects.toMatchObject({
      rule: 'panorama_in_tour',
    });
    await publish(listingId);
    expect(await roomFiles(listingId)).toBe(2);
  });

  it('is read back as it was written, info points and all', async () => {
    const listingId = await addHouse(env.db);
    await importTour(listingId);
    const { version, startSceneId, scenes } = await tourOf(listingId);
    const hotspots = [
      { id: 'oven', yaw: 1, pitch: -0.25, title: { ckb: 'فڕن', en: 'Oven' }, body: { ckb: 'نوێ' } },
      { id: 'sink', yaw: 2, pitch: 0, title: { ckb: 'سینک' } },
    ];
    const tiles = {
      baseUrl: 'https://media.example.com/a.jpg',
      tilesUrl: 'https://media.example.com/a',
      levels: [{ width: 4096, cols: 8, rows: 4 }],
    };
    const edited = scenes.map(({ id, name, initialView, links }, index) => ({
      id,
      name: index === 0 ? { ckb: 'ژووری میوان' } : name,
      floor: index,
      initialView,
      tiles,
      links: [...links],
      hotspots: index === 0 ? hotspots : [],
    }));
    const tour = { startSceneId, scenes: edited };
    await use().saveTour(env.context, { listingId, version, tour });
    const saved = await tourOf(listingId);
    expect(saved.scenes).toEqual(
      scenes.map((scene, index) => ({
        ...scene,
        name: edited[index]?.name,
        floor: index,
        hotspots: edited[index]?.hotspots,
        isNameByStaff: index === 0,
      })),
    );
  });
});

describe('tour writes at the same time', () => {
  /** Another write came first. Not found: a newer import took the place of the one named. */
  const LOST = [VersionConflictError, TourRuleError, MediaRuleError, NotFoundError];
  const lostRace = (reason: unknown) => LOST.some((kind) => reason instanceof kind);

  it('let one save win', async () => {
    const listingId = await addHouse(env.db);
    await importTour(listingId);
    const results = await Promise.allSettled([publish(listingId), publish(listingId)]);
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const lost = results.find((result) => result.status === 'rejected');
    expect(lost?.reason).toBeInstanceOf(VersionConflictError);
  });

  it('never deadlock with each other or with the files of the house', async () => {
    for (let round = 0; round < 5; round += 1) {
      const { listingId, writes } = await env.houseWithWrites();
      await importTour(listingId);
      const { importId, files } = await sentHouse(listingId, OTHER_XML);
      const all = [
        ...writes,
        () => publish(listingId),
        () => start(listingId, OTHER_XML),
        ...files.map((id) => () => env.worker.processMedia(id)),
        () => use().cancelTourImport(env.context, importId),
      ];
      const turned = [...all.slice(round * 2), ...all.slice(0, round * 2)];
      const results = await Promise.allSettled(turned.map((write) => write()));
      const failures = results.flatMap((result) =>
        result.status === 'rejected' && !lostRace(result.reason) ? [String(result.reason)] : [],
      );
      expect(failures).toEqual([]);
      const { published } = await tourOf(listingId);
      const kept = await env.db.select().from(media).where(eq(media.listingId, listingId));
      const ids = new Set(kept.map(({ id }) => id));
      for (const scene of published?.tour.scenes ?? []) expect(ids).toContain(scene.mediaId);
    }
  });
});
