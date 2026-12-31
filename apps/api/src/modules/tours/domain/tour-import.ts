import type { Direction, Door, Draft, LocalizedText, RoomImages, Tour, TourScene } from './tour.ts';
import { TourRuleError } from './tour-errors.ts';

export type ImportStatus = 'running' | 'finished' | 'cancelled' | 'expired';

/** A room as the folder's own tour file describes it. */
export type FolderRoom = {
  /** The id its scene gets, `room-<n>`. */
  readonly key: string;
  readonly sourceRoomId: string;
  readonly name: LocalizedText;
  readonly initialView: Direction;
  readonly links: readonly Door[];
  readonly faceSize: number;
  readonly tileSize: number;
  readonly overlap: number;
};

export type Folder = {
  readonly startSceneKey: string;
  /** SHA-256 of its tour file: only the same folder goes on with a running import. */
  readonly hash: string;
  readonly rooms: readonly FolderRoom[];
};

/** The room's file, while there is one. */
export type RoomFile = {
  readonly id: string;
  readonly status: 'uploading' | 'processing' | 'ready' | 'failed';
  readonly failure: string | null;
  /** Once it is ready. */
  readonly images: RoomImages | null;
  /** When it last moved on: sending began or ended, or the worker was done with it. */
  readonly updatedAt: Date;
};

export type ImportRoom = FolderRoom & {
  readonly id: string;
  readonly file: RoomFile | null;
};

export type TourImport = {
  readonly id: string;
  readonly listingId: string;
  readonly status: ImportStatus;
  readonly folderHash: string;
  readonly startSceneKey: string;
  /** Gone once the import ended. */
  readonly rooms: readonly ImportRoom[];
  readonly startedAt: Date;
  readonly updatedAt: Date;
};

export const MAX_FILES_PER_ROOM = 6144;
export const MAX_FILES_PER_IMPORT = 20_000;
/** An import nothing arrives for this long ends by itself. */
export const IDLE_AFTER_SECONDS = 24 * 60 * 60;
/** A room the worker has not finished in this long is not coming: its job was lost. */
const LOST_AFTER_SECONDS = 7 * 24 * 60 * 60;

/** Since when something must have happened: to the import, and to a room the worker still has. */
export const idleLimits = (now: Date) => ({
  import: new Date(now.getTime() - IDLE_AFTER_SECONDS * 1000),
  processing: new Date(now.getTime() - LOST_AFTER_SECONDS * 1000),
});

/**
 * Nothing has happened to it in a day. A room that waits for the worker has a week: a worker that
 * is away must not cost staff what they sent, but a lost job must not keep an import open for ever.
 */
export const isIdle = ({ updatedAt, rooms }: TourImport, now: Date) => {
  const limits = idleLimits(now);
  return (
    updatedAt < limits.import &&
    rooms.every(
      ({ file }) =>
        file === null ||
        file.updatedAt < (file.status === 'processing' ? limits.processing : limits.import),
    )
  );
};

/** Refuses a folder with more tile files than one import takes. */
export const ensureFileCounts = (counts: readonly number[]) => {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total > MAX_FILES_PER_IMPORT || counts.some((count) => count > MAX_FILES_PER_ROOM)) {
    throw new TourRuleError('too_many_files');
  }
};

/** Archived is final: an archived house takes no tour. */
export const ensureListingTakesTours = (listingStatus: string) => {
  if (listingStatus === 'archived') throw new TourRuleError('listing_archived');
};

export const ensureRunning = (tourImport: TourImport) => {
  if (tourImport.status !== 'running') throw new TourRuleError('import_ended');
};

/**
 * The import to go on with, or null to start a new one. Another folder is refused while one runs:
 * its rooms could end up in the wrong tour.
 */
export const importToContinue = <Current extends TourImport>(
  current: Current | null,
  folderHash: string,
): Current | null => {
  if (current?.status !== 'running') return null;
  if (current.folderHash !== folderHash) throw new TourRuleError('import_running');
  return current;
};

/** The room to send: one not sent yet, left unfinished, or whose file failed. */
export const roomToSend = (tourImport: TourImport, roomId: string): ImportRoom | null => {
  const room = tourImport.rooms.find(({ id }) => id === roomId);
  if (room === undefined) return null;
  if (room.file?.status === 'processing' || room.file?.status === 'ready') {
    throw new TourRuleError('room_already_sent');
  }
  return room;
};

/** The tour an import makes, once every room has its images; null before that. */
export const draftOf = (tourImport: TourImport, current: Tour | null): Draft | null => {
  const known = new Map(current?.scenes.map((scene) => [scene.sourceRoomId, scene]));
  const scenes = tourImport.rooms.map((room): TourScene | null => {
    if (room.file?.status !== 'ready' || room.file.images === null) return null;
    // The same room in the tour there was: staff keep the floor they set and the name they wrote.
    const before = known.get(room.sourceRoomId);
    const isNameByStaff = before?.isNameByStaff ?? false;
    return {
      id: room.key,
      mediaId: room.file.id,
      sourceRoomId: room.sourceRoomId,
      name: before !== undefined && isNameByStaff ? before.name : room.name,
      isNameByStaff,
      floor: before?.floor ?? 0,
      initialView: room.initialView,
      images: room.file.images,
      links: room.links,
      hotspots: [],
    };
  });
  if (scenes.length === 0 || scenes.includes(null)) return null;
  return {
    startSceneId: tourImport.startSceneKey,
    scenes: scenes.filter((scene) => scene !== null),
  };
};

/** What the audit log keeps of an import. */
export const importSnapshot = ({ listingId, status, rooms }: TourImport) => ({
  listingId,
  status,
  rooms: rooms.length,
});
