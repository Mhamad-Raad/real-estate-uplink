import { media, tourImportRooms, tourImports } from '@uplink/db';
import { and, asc, eq, exists, gte, lt, not, or, type SQL, sql } from 'drizzle-orm';
import type { Executor, Snapshot } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { TourImportRepository } from '../application/ports.ts';
import {
  type Folder,
  idleLimits,
  type ImportRoom,
  type TourImport,
} from '../domain/tour-import.ts';
import { roomImagesOf } from './room-images.ts';

type ImportRow = typeof tourImports.$inferSelect;
type RoomRow = {
  readonly room: typeof tourImportRooms.$inferSelect;
  readonly file: Pick<
    typeof media.$inferSelect,
    'id' | 'status' | 'failure' | 'variants' | 'tiles' | 'updatedAt'
  > | null;
};

const toRoom = ({ room, file }: RoomRow): ImportRoom => ({
  id: room.id,
  key: room.key,
  sourceRoomId: room.sourceRoomId,
  name: room.nameI18n,
  initialView: { yaw: room.initialYaw, pitch: room.initialPitch },
  links: room.links,
  faceSize: room.faceSize,
  tileSize: room.tileSize,
  overlap: room.overlap,
  file:
    file === null
      ? null
      : {
          id: file.id,
          status: file.status,
          failure: file.failure,
          images: roomImagesOf(file),
          updatedAt: file.updatedAt,
        },
});

const withRooms = async (executor: Executor, row: ImportRow): Promise<TourImport> => {
  const rooms = await executor
    .select({
      room: tourImportRooms,
      file: {
        id: media.id,
        status: media.status,
        failure: media.failure,
        variants: media.variants,
        tiles: media.tiles,
        updatedAt: media.updatedAt,
      },
    })
    .from(tourImportRooms)
    .leftJoin(media, eq(media.id, tourImportRooms.mediaId))
    .where(eq(tourImportRooms.importId, row.id))
    .orderBy(asc(tourImportRooms.sortOrder));
  return {
    id: row.id,
    listingId: row.listingId,
    status: row.status,
    folderHash: row.folderHash,
    startSceneKey: row.startSceneKey,
    rooms: rooms.map(toRoom),
    startedAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

const written = <Row>(row: Row | undefined): Row => {
  if (row === undefined) throw new Error('The tour import was not written');
  return row;
};

type Reads = Pick<TourImportRepository, 'findByListing' | 'findById' | 'factsOf' | 'findIdle'>;

const findOne = async (executor: Executor, where: SQL) => {
  const [row] = await executor.select().from(tourImports).where(where);
  return row === undefined ? null : withRooms(executor, row);
};

/** The rooms' part of `isIdle`: one whose file changed lately, or that the worker may still do. */
const hasRecentRoom = (executor: Executor, limits: ReturnType<typeof idleLimits>) =>
  exists(
    executor
      .select({ id: tourImportRooms.id })
      .from(tourImportRooms)
      .innerJoin(media, eq(media.id, tourImportRooms.mediaId))
      .where(
        and(
          eq(tourImportRooms.importId, tourImports.id),
          or(
            gte(media.updatedAt, limits.import),
            and(eq(media.status, 'processing'), gte(media.updatedAt, limits.processing)),
          ),
        ),
      ),
  );

const reads = (executor: () => Executor, snapshot: Snapshot): Reads => ({
  findByListing: (listingId) =>
    snapshot((open) => findOne(open, eq(tourImports.listingId, listingId))),
  findById: (id) => snapshot((open) => findOne(open, eq(tourImports.id, id))),
  factsOf: async (mediaId) => {
    const { faceSize, tileSize, overlap } = tourImportRooms;
    const [row] = await executor()
      .select({ faceSize, tileSize, overlap })
      .from(tourImportRooms)
      .where(eq(tourImportRooms.mediaId, mediaId));
    return row ?? null;
  },
  findIdle: (now, limit) => {
    const limits = idleLimits(now);
    return executor()
      .select({ id: tourImports.id, listingId: tourImports.listingId })
      .from(tourImports)
      .where(
        and(
          eq(tourImports.status, 'running'),
          lt(tourImports.updatedAt, limits.import),
          not(hasRecentRoom(executor(), limits)),
        ),
      )
      .orderBy(asc(tourImports.updatedAt))
      .limit(limit);
  },
});

const start = async (executor: Executor, listingId: string, folder: Folder) => {
  await executor.delete(tourImports).where(eq(tourImports.listingId, listingId));
  const [row] = await executor
    .insert(tourImports)
    .values({ listingId, folderHash: folder.hash, startSceneKey: folder.startSceneKey })
    .returning();
  const started = written(row);
  await executor.insert(tourImportRooms).values(
    folder.rooms.map(({ name, initialView, ...room }, sortOrder) => ({
      ...room,
      importId: started.id,
      sortOrder,
      nameI18n: name,
      initialYaw: initialView.yaw,
      initialPitch: initialView.pitch,
    })),
  );
  return withRooms(executor, started);
};

/** Imports in Postgres, on the open transaction. */
export const createDrizzleTourImportRepository = (
  executor: () => Executor,
  snapshot: Snapshot,
): TourImportRepository => ({
  ...reads(executor, snapshot),
  start: (listingId, folder) => start(executor(), listingId, folder),
  setRoomFile: async (importId, roomId, mediaId) => {
    await executor()
      .update(tourImportRooms)
      .set({ mediaId })
      .where(and(eq(tourImportRooms.importId, importId), eq(tourImportRooms.id, roomId)));
    await executor()
      .update(tourImports)
      .set({ updatedAt: sql`now()` })
      .where(eq(tourImports.id, importId));
  },
  end: async (id, status) => {
    await executor().delete(tourImportRooms).where(eq(tourImportRooms.importId, id));
    const [row] = await executor()
      .update(tourImports)
      .set({ status, updatedAt: sql`now()` })
      .where(eq(tourImports.id, id))
      .returning();
    return withRooms(executor(), written(row));
  },
});
