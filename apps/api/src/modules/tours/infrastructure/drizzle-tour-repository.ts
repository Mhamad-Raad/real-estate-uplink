import { media, tourHotspots, tourLinks, tours, tourScenes } from '@uplink/db';
import { asc, eq, sql } from 'drizzle-orm';
import type { Executor, Snapshot } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { TourRepository } from '../application/ports.ts';
import type { Draft, Tour, TourScene } from '../domain/tour.ts';
import { roomImagesOf } from './room-images.ts';

const sceneColumns = {
  rowId: tourScenes.id,
  key: tourScenes.key,
  mediaId: tourScenes.mediaId,
  sourceRoomId: tourScenes.sourceRoomId,
  name: tourScenes.nameI18n,
  isNameByStaff: tourScenes.isNameByStaff,
  floor: tourScenes.floor,
  yaw: tourScenes.initialYaw,
  pitch: tourScenes.initialPitch,
  variants: media.variants,
  tiles: media.tiles,
};

const readRows = async (executor: Executor, tourId: string) => {
  const scenes = await executor
    .select(sceneColumns)
    .from(tourScenes)
    .innerJoin(media, eq(media.id, tourScenes.mediaId))
    .where(eq(tourScenes.tourId, tourId))
    .orderBy(asc(tourScenes.sortOrder));
  // Ids are time-ordered and rows are written in the order of the tour.
  const links = await executor
    .select({
      from: tourLinks.fromSceneId,
      to: tourLinks.toSceneId,
      yaw: tourLinks.yaw,
      pitch: tourLinks.pitch,
    })
    .from(tourLinks)
    .innerJoin(tourScenes, eq(tourScenes.id, tourLinks.fromSceneId))
    .where(eq(tourScenes.tourId, tourId))
    .orderBy(asc(tourLinks.id));
  const hotspots = await executor
    .select({
      scene: tourHotspots.sceneId,
      id: tourHotspots.key,
      yaw: tourHotspots.yaw,
      pitch: tourHotspots.pitch,
      title: tourHotspots.titleI18n,
      body: tourHotspots.bodyI18n,
    })
    .from(tourHotspots)
    .innerJoin(tourScenes, eq(tourScenes.id, tourHotspots.sceneId))
    .where(eq(tourScenes.tourId, tourId))
    .orderBy(asc(tourHotspots.id));
  return { scenes, links, hotspots };
};

type Rows = Awaited<ReturnType<typeof readRows>>;

const broken = (what: string): never => {
  throw new Error(`A tour in the database is broken: ${what}`);
};

const scenesOf = ({ scenes, links, hotspots }: Rows): TourScene[] => {
  const keys = new Map(scenes.map(({ rowId, key }) => [rowId, key]));
  return scenes.map(({ rowId, key, yaw, pitch, variants, tiles, ...scene }) => ({
    ...scene,
    id: key,
    initialView: { yaw, pitch },
    images: roomImagesOf({ variants, tiles }) ?? broken('a room without images'),
    links: links
      .filter(({ from }) => from === rowId)
      .map((link) => ({
        to: keys.get(link.to) ?? broken('a door to another tour'),
        yaw: link.yaw,
        pitch: link.pitch,
      })),
    hotspots: hotspots
      .filter((hotspot) => hotspot.scene === rowId)
      .map(({ id, title, body, ...at }) => ({
        id,
        yaw: at.yaw,
        pitch: at.pitch,
        title,
        ...(body === null ? {} : { body }),
      })),
  }));
};

const findByListing = async (executor: Executor, listingId: string): Promise<Tour | null> => {
  const [row] = await executor.select().from(tours).where(eq(tours.listingId, listingId));
  if (row === undefined) return null;
  const rows = await readRows(executor, row.id);
  const start = rows.scenes.find(({ rowId }) => rowId === row.startSceneId);
  const { published, publishedVersion } = row;
  return {
    id: row.id,
    listingId,
    version: row.version,
    startSceneId: start?.key ?? broken('no start room'),
    scenes: scenesOf(rows),
    published:
      published === null || publishedVersion === null
        ? null
        : { tour: published, version: publishedVersion },
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
  };
};

/** Writes the draft's rooms in the place of those there were. */
const writeDraft = async (executor: Executor, tourId: string, draft: Draft) => {
  await executor.delete(tourScenes).where(eq(tourScenes.tourId, tourId));
  const written = await executor
    .insert(tourScenes)
    .values(
      draft.scenes.map((scene, sortOrder) => ({
        tourId,
        key: scene.id,
        mediaId: scene.mediaId,
        sourceRoomId: scene.sourceRoomId,
        nameI18n: scene.name,
        isNameByStaff: scene.isNameByStaff,
        floor: scene.floor,
        sortOrder,
        initialYaw: scene.initialView.yaw,
        initialPitch: scene.initialView.pitch,
      })),
    )
    .returning({ id: tourScenes.id, key: tourScenes.key });
  const ids = new Map(written.map(({ id, key }) => [key, id]));
  const idOf = (key: string) => ids.get(key) ?? broken(`no room ${key}`);
  const links = draft.scenes.flatMap((scene) =>
    scene.links.map(({ to, yaw, pitch }) => ({
      fromSceneId: idOf(scene.id),
      toSceneId: idOf(to),
      yaw,
      pitch,
    })),
  );
  if (links.length > 0) await executor.insert(tourLinks).values(links);
  const hotspots = draft.scenes.flatMap((scene) =>
    scene.hotspots.map(({ id, yaw, pitch, title, body }) => ({
      sceneId: idOf(scene.id),
      key: id,
      yaw,
      pitch,
      titleI18n: title,
      bodyI18n: body ?? null,
    })),
  );
  if (hotspots.length > 0) await executor.insert(tourHotspots).values(hotspots);
  return idOf(draft.startSceneId);
};

const reread = async (executor: Executor, listingId: string) =>
  (await findByListing(executor, listingId)) ?? broken('not written');

/** Tours in Postgres, on the open transaction. */
export const createDrizzleTourRepository = (
  executor: () => Executor,
  snapshot: Snapshot,
): TourRepository => ({
  findByListing: (listingId) => snapshot((open) => findByListing(open, listingId)),
  create: async (listingId, draft) => {
    const [row] = await executor().insert(tours).values({ listingId }).returning({ id: tours.id });
    const id = row?.id ?? broken('not written');
    const startSceneId = await writeDraft(executor(), id, draft);
    await executor().update(tours).set({ startSceneId }).where(eq(tours.id, id));
    return reread(executor(), listingId);
  },
  save: async (tour) => {
    const startSceneId = await writeDraft(executor(), tour.id, tour);
    await executor()
      .update(tours)
      .set({
        startSceneId,
        version: tour.version,
        status: tour.published === null ? 'draft' : 'published',
        published: tour.published?.tour ?? null,
        publishedVersion: tour.published?.version ?? null,
        publishedAt: tour.publishedAt,
        updatedAt: sql`now()`,
      })
      .where(eq(tours.id, tour.id));
    return reread(executor(), tour.listingId);
  },
});
