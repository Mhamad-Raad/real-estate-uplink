import type { I18nText, StaffTour, StaffTourScene } from '@uplink/contracts';
import { SAMPLE_TOUR_ROOMS, sampleRoomTiles } from '@uplink/contracts/samples';
import { placeRoomName } from '@uplink/i18n/messages/place-room-name';
import { type ImportedScene, tourFromPano2vr } from '@uplink/pano2vr';
import { findListing, replaceListing } from './staff-listings.ts';
import { record, type SampleStore, type SampleTourImport } from './store.ts';

/** The folder has names in English at most, so Kurdish gets the same until staff write it. */
export const roomName = ({ name }: ImportedScene, index: number): I18nText =>
  name === null ? placeRoomName(index + 1) : { ckb: name, en: name };

/** The folder's rooms, each with a sample room's pictures; rooms the tour had keep name and floor. */
const roomsOf = ({ folder }: SampleTourImport, code: string, current: StaffTour | undefined) => {
  // By scene id here. The API finds a room by Pano2VR's own id, and keeps only names staff wrote.
  const known = new Map(current?.scenes.map((scene) => [scene.id, scene]));
  return tourFromPano2vr(folder).scenes.map((scene, index): StaffTourScene => {
    const { id, initialView, links } = scene;
    const pictures = SAMPLE_TOUR_ROOMS[index % SAMPLE_TOUR_ROOMS.length] ?? 'hall';
    return {
      id,
      name: known.get(id)?.name ?? roomName(scene, index),
      floor: known.get(id)?.floor ?? 0,
      initialView,
      links: [...links],
      hotspots: [],
      tiles: sampleRoomTiles(code, pictures),
    };
  });
};

/** Builds the house's draft from an import whose rooms are all ready. What is published stays. */
export const buildDraft = (store: SampleStore, found: SampleTourImport) => {
  const { listingId } = found.tourImport;
  const listing = findListing(store, listingId);
  const current = store.state.tours.find((tour) => tour.listingId === listingId);
  const built: StaffTour = {
    id: current?.id ?? store.newId('tour'),
    listingId,
    status: current?.status ?? 'draft',
    hasUnpublishedChanges: current?.status === 'published',
    startSceneId: tourFromPano2vr(found.folder).startSceneId,
    scenes: roomsOf(found, listing.code, current),
    version: (current?.version ?? 0) + 1,
    publishedAt: current?.publishedAt ?? null,
    updatedAt: store.now().toISOString(),
  };
  store.state.tours = [built, ...store.state.tours.filter(({ id }) => id !== built.id)];
  if (listing.tourId !== built.id) replaceListing(store, { ...listing, tourId: built.id });
  record(store, {
    action: 'update',
    entity: 'tour',
    entityId: built.id,
    entityLabel: listing.code,
    changes: [],
  });
};
