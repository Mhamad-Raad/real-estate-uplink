import type { Folder, FolderRoom, TourImport } from '../../src/modules/tours/domain/tour-import.ts';
import type { Tour, TourScene } from '../../src/modules/tours/domain/tour.ts';
import { LISTING_ID } from './media-fixtures.ts';

const AT = new Date('2026-12-24T10:00:00.000Z');
const VIEW = { yaw: 0, pitch: 0 };

export const imagesOf = (mediaId: string) => ({
  baseKey: `public/media/${mediaId}/base.jpg`,
  tiles: {
    folderKey: `public/media/${mediaId}/tiles`,
    levels: [{ width: 4096, cols: 8, rows: 4 }],
  },
});

export const sceneOf = (number: number, changes: Partial<TourScene> = {}): TourScene => {
  const mediaId = changes.mediaId ?? `file-${String(number)}`;
  return {
    id: `room-${String(number)}`,
    mediaId,
    sourceRoomId: `node${String(number)}`,
    name: { ckb: `ژووری ${String(number)}`, en: `Room ${String(number)}` },
    isNameByStaff: false,
    floor: 0,
    initialView: VIEW,
    images: imagesOf(mediaId),
    links: [{ to: `room-${String(number === 1 ? 2 : 1)}`, yaw: 1, pitch: 0 }],
    hotspots: [],
    ...changes,
  };
};

/** A draft of two rooms, each with a door to the other. */
export const tourOf = (changes: Partial<Tour> = {}): Tour => ({
  id: 'tour-1',
  listingId: LISTING_ID,
  version: 1,
  startSceneId: 'room-1',
  scenes: [sceneOf(1), sceneOf(2)],
  published: null,
  publishedAt: null,
  updatedAt: AT,
  ...changes,
});

const folderRoom = (number: number): FolderRoom => ({
  key: `room-${String(number)}`,
  sourceRoomId: `node${String(number)}`,
  name: { ckb: `Folder ${String(number)}`, en: `Folder ${String(number)}` },
  initialView: VIEW,
  links: [{ to: `room-${String(number === 1 ? 2 : 1)}`, yaw: 2, pitch: 0 }],
  faceSize: 288,
  tileSize: 128,
  overlap: 1,
});

export const folderOf = (changes: Partial<Folder> = {}): Folder => ({
  startSceneKey: 'room-1',
  hash: 'hash-a',
  rooms: [folderRoom(1), folderRoom(2)],
  ...changes,
});

type RoomFile = NonNullable<TourImport['rooms'][number]['file']>;

/** An import of `folderOf()`, its rooms with these files. */
export const importOf = (
  files: readonly (RoomFile['status'] | null)[] = [null, null],
  changes: Partial<TourImport> = {},
): TourImport => ({
  id: 'import-1',
  listingId: LISTING_ID,
  status: 'running',
  folderHash: 'hash-a',
  startSceneKey: 'room-1',
  rooms: folderOf().rooms.map((room, index) => {
    const status = files[index] ?? null;
    const id = `new-${String(index + 1)}`;
    const images = status === 'ready' ? imagesOf(id) : null;
    return {
      ...room,
      id: `import-room-${String(index + 1)}`,
      file: status === null ? null : { id, status, failure: null, images, updatedAt: AT },
    };
  }),
  startedAt: AT,
  updatedAt: AT,
  ...changes,
});
