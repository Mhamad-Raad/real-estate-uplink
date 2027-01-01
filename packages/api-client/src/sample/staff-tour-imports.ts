import {
  type MediaUpload,
  ROOM_PACK_CONTENT_TYPE,
  startTourImportRequestSchema,
  type StartTourRoomUploadRequest,
  startTourRoomUploadRequestSchema,
  type TourImport,
  type TourImportPlan,
  type TourImportRoom,
} from '@uplink/contracts';
import {
  Pano2vrError,
  type Pano2vrTour,
  parsePanoXml,
  roomFiles,
  tourFromPano2vr,
} from '@uplink/pano2vr';
import type { StaffTourImportApi } from '../port.ts';
import { ensureSeesHouse, ensureWorksOnMedia } from './staff-listing-view.ts';
import { findListing } from './staff-listings.ts';
import { lookAtFiles } from './staff-media-files.ts';
import { openUpload } from './staff-media.ts';
import { buildDraft, roomName } from './staff-tour-draft.ts';
import { tourRuleBroken } from './staff-tours.ts';
import { answer, notFound, parseInput, type SampleStore, type SampleTourImport } from './store.ts';

const readFolder = (panoXml: string): Pano2vrTour => {
  try {
    return parsePanoXml(panoXml);
  } catch (error) {
    if (!(error instanceof Pano2vrError)) throw error;
    const { code } = error;
    const isCount = code === 'too_many_rooms' || code === 'too_many_doors';
    throw tourRuleBroken(isCount ? code : 'pano_xml_invalid');
  }
};

const keep = (store: SampleStore, found: SampleTourImport, changes: Partial<TourImport>) => {
  const kept = { ...found, tourImport: { ...found.tourImport, ...changes } };
  store.state.tourImports.set(kept.tourImport.listingId, kept);
  return kept;
};

const end = (store: SampleStore, found: SampleTourImport, status: 'finished' | 'cancelled') =>
  keep(store, found, { status, rooms: [], updatedAt: store.now().toISOString() });

/** The room as its file is now; without one its sending has to begin, or begin again. */
const lookAtRoom = (store: SampleStore, room: TourImportRoom): TourImportRoom => {
  const media = room.mediaId === null ? undefined : store.state.uploads.get(room.mediaId)?.media;
  if (media === undefined) return { ...room, status: 'waiting', failure: null, mediaId: null };
  return { ...room, status: media.status, failure: media.failure };
};

/** The house's import, with what the worker did since it was last looked at. */
const lookAtImport = (store: SampleStore, listingId: string): SampleTourImport | undefined => {
  const found = store.state.tourImports.get(listingId);
  if (found?.tourImport.status !== 'running') return found;
  lookAtFiles(store, listingId);
  const rooms = found.tourImport.rooms.map((room) => lookAtRoom(store, room));
  if (rooms.some(({ status }) => status !== 'ready')) return keep(store, found, { rooms });
  buildDraft(store, found);
  return end(store, found, 'finished');
};

const planOf = ({ tourImport, folder }: SampleTourImport): TourImportPlan => ({
  import: tourImport,
  files: tourImport.rooms.flatMap(({ id }, index) => {
    const room = folder.rooms[index];
    return room === undefined ? [] : [{ roomId: id, paths: roomFiles(room) }];
  }),
});

const findRunning = (store: SampleStore, importId: string): SampleTourImport => {
  const listingId = [...store.state.tourImports.values()].find(
    ({ tourImport }) => tourImport.id === importId,
  )?.tourImport.listingId;
  if (listingId === undefined) throw notFound('The import');
  ensureWorksOnMedia(store, findListing(store, listingId));
  const found = lookAtImport(store, listingId);
  if (found?.tourImport.status !== 'running') throw tourRuleBroken('import_ended');
  return found;
};

const begin = (store: SampleStore, listingId: string, panoXml: string): SampleTourImport => {
  const at = store.now().toISOString();
  const folder = readFolder(panoXml);
  const rooms = tourFromPano2vr(folder).scenes.map((scene, index) => ({
    id: store.newId('tour-import-room'),
    name: roomName(scene, index),
    status: 'waiting' as const,
    failure: null,
    mediaId: null,
  }));
  const id = store.newId('tour-import');
  const started: SampleTourImport = {
    folder,
    panoXml,
    tourImport: { id, listingId, status: 'running', rooms, startedAt: at, updatedAt: at },
  };
  store.state.tourImports.set(listingId, started);
  return started;
};

const start = (store: SampleStore, listingId: string, request: unknown): TourImportPlan => {
  const house = findListing(store, listingId);
  ensureWorksOnMedia(store, house);
  const { panoXml } = parseInput(startTourImportRequestSchema, request);
  if (house.status === 'archived') throw tourRuleBroken('listing_archived');
  const current = lookAtImport(store, listingId);
  if (current?.tourImport.status !== 'running') return planOf(begin(store, listingId, panoXml));
  if (current.panoXml !== panoXml) throw tourRuleBroken('import_running');
  return planOf(current);
};

const cancel = (store: SampleStore, importId: string): TourImport => {
  const found = findRunning(store, importId);
  for (const { mediaId } of found.tourImport.rooms) {
    if (mediaId !== null) store.state.uploads.delete(mediaId);
  }
  return end(store, found, 'cancelled').tourImport;
};

const sendRoom = (
  store: SampleStore,
  importId: string,
  roomId: string,
  request: StartTourRoomUploadRequest,
): MediaUpload => {
  const { bytes } = parseInput(startTourRoomUploadRequestSchema, request);
  const found = findRunning(store, importId);
  const { listingId, rooms } = found.tourImport;
  const room = rooms.find(({ id }) => id === roomId);
  if (room === undefined) throw notFound('The room');
  if (room.status === 'processing' || room.status === 'ready') {
    throw tourRuleBroken('room_already_sent');
  }
  if (room.mediaId !== null) store.state.uploads.delete(room.mediaId);
  const upload = openUpload(store, findListing(store, listingId), {
    kind: 'panorama',
    contentType: ROOM_PACK_CONTENT_TYPE,
    bytes,
  });
  const sending = {
    ...room,
    status: 'uploading',
    failure: null,
    mediaId: upload.media.id,
  } as const;
  keep(store, found, {
    updatedAt: store.now().toISOString(),
    rooms: rooms.map((one) => (one.id === roomId ? sending : one)),
  });
  return upload;
};

/** Imports kept in memory: the folder is really read; sample rooms stand in for its pictures. */
export const sampleTourImportsApi = (store: SampleStore): StaffTourImportApi => ({
  getTourImport: (listingId, options) =>
    answer(store, options, () => {
      ensureSeesHouse(store, findListing(store, listingId));
      return lookAtImport(store, listingId)?.tourImport ?? null;
    }),
  startTourImport: (listingId, request, options) =>
    answer(store, options, () => start(store, listingId, request)),
  cancelTourImport: (importId, options) => answer(store, options, () => cancel(store, importId)),
  startTourRoomUpload: (importId, roomId, request, options) =>
    answer(store, options, () => sendRoom(store, importId, roomId, request)),
});
