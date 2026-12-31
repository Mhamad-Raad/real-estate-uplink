import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { describe, expect, it } from 'vitest';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';
import { LISTING_ID, MEDIA_AT } from '../../../../tests/support/media-fixtures.ts';
import { bodyOf, inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import { IDLE_AFTER_SECONDS } from '../domain/tour-import.ts';

const AGENT = staffAs('agent');
const OTHER_XML = FIXTURE_XML.replace('start="node2"', 'start="node5"');
const PACK_HEAD = [...new TextEncoder().encode('UPLROOM1')];
const PACK = bodyOf(PACK_HEAD);

const LARGE_ROOMS = ['node1', 'node2', 'node3', 'node4'] as const;
const roomXml = (id: string) => `<panorama id="${id}">
  <input overlap="1" leveltilesize="128" width="4096" height="4096"
    leveltileurl="tiles/${id}/cf_%c/l_%l/c_%x/tile_%y.jpg"><level width="4096" height="4096"/></input>
  <view><start pan="0" tilt="0" fov="70"/></view><userdata title=""/><hotspots/></panorama>`;

type Env = ReturnType<typeof inMemoryMedia>;

const start = (env: Env, panoXml = FIXTURE_XML, context = AGENT) =>
  env.tours.startTourImport(context, { listingId: LISTING_ID, panoXml });

/** Sends a room as the browser does; `body` is what the worker finds. */
const send = async (env: Env, importId: string, roomId: string, body = PACK) => {
  const input = { importId, roomId, bytes: body.byteLength };
  const { media } = await env.tours.sendRoom(AGENT, input);
  const uploadId = env.store.file(media.id)?.uploadId ?? '';
  env.storage.sendParts(uploadId, [{ number: 1, size: body.byteLength }]);
  await env.useCases.completeUpload(AGENT, media.id);
  env.files.privateObjects.set(media.storageKey, { body, contentType: ROOM_PACK_CONTENT_TYPE });
  return media;
};

/** Sends every room of the folder and lets the worker finish. */
const importAll = async (env: Env, panoXml = FIXTURE_XML) => {
  const { tourImport } = await start(env, panoXml);
  const files: string[] = [];
  for (const room of tourImport.rooms) {
    const { id } = await send(env, tourImport.id, room.id);
    await env.worker.processMedia(id);
    files.push(id);
  }
  return files;
};
const current = (env: Env) => env.tours.getTourImport(AGENT, LISTING_ID);
const tourNow = async (env: Env) => {
  const tour = await env.tours.getTour(AGENT, LISTING_ID);
  if (tour === null) throw new Error('No tour');
  return tour;
};
const actions = (env: Env) => env.store.state.audit.map(({ action }) => action);

describe('starting an import', () => {
  it('needs the right to build tours, checked before the file is read', async () => {
    const env = inMemoryMedia();
    for (const role of ['viewer', 'photographer'] as const) {
      await expect(start(env, 'not a tour', staffAs(role))).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    }
    expect(actions(env)).toEqual([]);
  });

  it('is open to the photographer of the house', async () => {
    const env = inMemoryMedia();
    const photographer = staffAs('photographer');
    env.store.addListing({ id: LISTING_ID, photographerId: photographer.actor.id });
    expect((await start(env, FIXTURE_XML, photographer)).tourImport.status).toBe('running');
  });

  it('is refused for an archived or missing house', async () => {
    const env = inMemoryMedia();
    env.store.addListing({ id: LISTING_ID, status: 'archived' });
    await expect(start(env)).rejects.toMatchObject({ rule: 'listing_archived' });
    env.store.addListing({ id: LISTING_ID, deleted: true });
    await expect(start(env)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    ['no tour', '<html></html>'],
    ['a document type', `<!DOCTYPE tour [<!ENTITY a "b">]>${FIXTURE_XML}`],
  ])('refuses a file with %s', async (_, panoXml) => {
    await expect(start(inMemoryMedia(), panoXml)).rejects.toMatchObject({
      rule: 'pano_xml_invalid',
    });
  });

  it('refuses a folder with more files than one import takes, and starts nothing', async () => {
    const env = inMemoryMedia();
    // Rooms of 6,144 tiles each: four of them are over 20,000 files.
    const large = LARGE_ROOMS.reduce(
      (xml, id) => xml.replace('</tour>', `${roomXml(id)}</tour>`),
      `<tour start="${LARGE_ROOMS[0]}"></tour>`,
    );
    await expect(start(env, large)).rejects.toMatchObject({ rule: 'too_many_files' });
    expect(await current(env)).toBeNull();
  });

  it('answers the same import and files again, with one audit entry', async () => {
    const env = inMemoryMedia();
    const first = await start(env);
    expect(await start(env)).toEqual(first);
    await expect(start(env, OTHER_XML)).rejects.toMatchObject({ rule: 'import_running' });
    expect(actions(env)).toEqual(['tour.import.start']);
    expect(first.files[0]?.paths).toHaveLength(54);
  });
});

describe('sending rooms', () => {
  it('builds the draft when the last room is ready, and nothing before', async () => {
    const env = inMemoryMedia();
    const files = await importAll(env);
    const tour = await tourNow(env);
    expect(tour.scenes.map(({ mediaId }) => mediaId)).toEqual(files);
    expect(tour).toMatchObject({ version: 1, published: null });
    expect(await current(env)).toMatchObject({ status: 'finished', rooms: [] });
    expect(actions(env).slice(-3)).toEqual(['media.ready', 'tour.build', 'tour.import.finish']);
  });

  it('takes the place of an unfinished sending, whose parts go', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const input = { importId: tourImport.id, roomId: tourImport.rooms[0]?.id ?? '', bytes: 100 };
    const first = await env.tours.sendRoom(AGENT, input);
    const second = await env.tours.sendRoom(AGENT, input);
    expect(env.store.file(first.media.id)).toBeUndefined();
    expect((await current(env))?.rooms[0]?.file?.id).toBe(second.media.id);
    const [purge] = env.store.state.jobs;
    expect(purge).toMatchObject({ name: 'purge', objects: { uploads: [{}] } });
  });

  it('takes a failed room again', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const roomId = tourImport.rooms[0]?.id ?? '';
    const { id } = await send(env, tourImport.id, roomId, bodyOf(PACK_HEAD, 'BROKEN'));
    await env.worker.processMedia(id);
    expect((await current(env))?.rooms[0]?.file).toMatchObject({
      status: 'failed',
      failure: 'image_unreadable',
    });
    await send(env, tourImport.id, roomId);
    expect(env.store.file(id)).toBeUndefined();
  });

  it('keeps the room empty when its row cannot be written', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    env.store.failAudit = true;
    const input = { importId: tourImport.id, roomId: tourImport.rooms[0]?.id ?? '', bytes: 100 };
    await expect(env.tours.sendRoom(AGENT, input)).rejects.toThrow('audit is down');
    expect((await current(env))?.rooms[0]?.file).toBeNull();
  });

  it('knows no room of another import, and none once it ended', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const input = { importId: tourImport.id, roomId: 'elsewhere', bytes: 100 };
    await expect(env.tours.sendRoom(AGENT, input)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await env.tours.cancelTourImport(AGENT, tourImport.id);
    await expect(env.tours.sendRoom(AGENT, input)).rejects.toMatchObject({ rule: 'import_ended' });
  });
});

describe('an import that does not finish', () => {
  it('is cancelled with what it sent, and the tour stays', async () => {
    const env = inMemoryMedia();
    await importAll(env);
    const before = await tourNow(env);
    const { tourImport } = await start(env, OTHER_XML);
    const { id } = await send(env, tourImport.id, tourImport.rooms[0]?.id ?? '');
    await env.tours.cancelTourImport(AGENT, tourImport.id);
    expect(env.store.file(id)).toBeUndefined();
    expect(await tourNow(env)).toEqual(before);
    // The worker may still have the job.
    await env.worker.processMedia(id);
    expect(await tourNow(env)).toEqual(before);
    expect(actions(env).slice(-2)).toEqual(['tour.rooms.clear', 'tour.import.cancel']);
  });

  it('ends by itself a day after the last thing arrived, not sooner', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const { id } = await send(env, tourImport.id, tourImport.rooms[0]?.id ?? '');
    await env.worker.processMedia(id);
    env.time.now = new Date(MEDIA_AT.getTime() + IDLE_AFTER_SECONDS * 1000);
    expect(await env.worker.expireTourImports()).toBe(0);
    env.time.now = new Date(env.time.now.getTime() + 1);
    expect(await env.worker.expireTourImports()).toBe(1);
    expect(await current(env)).toMatchObject({ status: 'expired', rooms: [] });
    expect(env.store.file(id)).toBeUndefined();
    expect(await env.worker.expireTourImports()).toBe(0);
  });

  it('does not end while the worker has a room to do, and has a day again once that failed', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const { id } = await send(env, tourImport.id, tourImport.rooms[0]?.id ?? '');
    env.time.now = new Date(MEDIA_AT.getTime() + 3 * IDLE_AFTER_SECONDS * 1000);
    expect(await env.worker.expireTourImports()).toBe(0);
    await env.worker.failMedia(id);
    expect(await env.worker.expireTourImports()).toBe(0);
    // Tried again just before the day is over.
    env.time.now = new Date(env.time.now.getTime() + IDLE_AFTER_SECONDS * 1000);
    await env.useCases.retryMedia(AGENT, id);
    env.time.now = new Date(env.time.now.getTime() + IDLE_AFTER_SECONDS * 1000);
    expect(await env.worker.expireTourImports()).toBe(0);
    await env.worker.processMedia(id);
    expect(await env.worker.expireTourImports()).toBe(0);
    expect((await current(env))?.rooms[0]?.file?.status).toBe('ready');
  });

  it('ends all the same when a room waited for the worker for over a week', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const { id } = await send(env, tourImport.id, tourImport.rooms[0]?.id ?? '');
    const week = 7 * IDLE_AFTER_SECONDS * 1000;
    env.time.now = new Date(MEDIA_AT.getTime() + week);
    expect(await env.worker.expireTourImports()).toBe(0);
    env.time.now = new Date(env.time.now.getTime() + 1);
    expect(await env.worker.expireTourImports()).toBe(1);
    expect(env.store.file(id)).toBeUndefined();
  });

  it('leaves no file for a day that no customer ever saw', async () => {
    const env = inMemoryMedia();
    const { tourImport } = await start(env);
    const [first, second] = tourImport.rooms;
    const ready = await send(env, tourImport.id, first?.id ?? '');
    await env.worker.processMedia(ready.id);
    const input = { importId: tourImport.id, roomId: second?.id ?? '', bytes: 100 };
    const unfinished = await env.tours.sendRoom(AGENT, input);
    env.store.state.jobs = [];
    await env.tours.cancelTourImport(AGENT, tourImport.id);
    const purges = env.store.state.jobs.filter((job) => job.name === 'purge');
    expect(purges).toHaveLength(2);
    const waitOf = (id: string) =>
      purges.find(({ objects }) => objects.publicPrefixes[0]?.includes(id))?.afterSeconds;
    expect(waitOf(ready.id)).toBeUndefined();
    // Its parts may still be joined.
    expect(waitOf(unfinished.media.id)).toBe(600);
  });

  it('is also cleared when its house was deleted', async () => {
    const env = inMemoryMedia();
    await start(env);
    env.store.addListing({ id: LISTING_ID, deleted: true });
    env.time.now = new Date(MEDIA_AT.getTime() + IDLE_AFTER_SECONDS * 1000 + 1);
    expect(await env.worker.expireTourImports()).toBe(1);
  });
});
