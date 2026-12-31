import {
  type ChangeTourStatusRequest,
  type SaveTourRequest,
  type StaffTour,
  type StaffTourScene,
  type TourRuleCode,
  changeTourStatusRequestSchema,
  saveTourRequestSchema,
  tourGraphProblems,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import { ensurePublishes, ensureSeesHouse, ensureWorksOnMedia } from './staff-listing-view.ts';
import { findListing } from './staff-listings.ts';
import {
  type SampleStore,
  answer,
  checkVersion,
  notFound,
  parseInput,
  record,
  sampleError,
} from './store.ts';

const findTour = (store: SampleStore, listingId: string) => {
  const tour = store.state.tours.find((item) => item.listingId === listingId);
  if (!tour) throw notFound('The tour');
  return tour;
};

/** Named as the API names it, for the dashboard to pick its words by. */
export const tourRuleBroken = (rule: TourRuleCode) =>
  sampleError('VALIDATION_FAILED', `Tour rule broken: ${rule}`, { rule });

/** The rooms sent, each with the images it has: the ones sent back are not read. */
const roomsOf = (current: StaffTour, sent: readonly StaffTourScene[]): StaffTourScene[] => {
  const tiles = new Map(current.scenes.map((scene) => [scene.id, scene.tiles]));
  return sent.map((scene) => {
    const own = tiles.get(scene.id);
    if (own === undefined) throw tourRuleBroken('room_unknown');
    return { ...scene, tiles: own };
  });
};

const saveTour = (store: SampleStore, listingId: string, request: SaveTourRequest): StaffTour => {
  const { version, tour } = parseInput(saveTourRequestSchema, request);
  const listing = findListing(store, listingId);
  const current = findTour(store, listingId);
  checkVersion(current, version);
  const saved: StaffTour = {
    ...current,
    startSceneId: tour.startSceneId,
    scenes: roomsOf(current, tour.scenes),
    hasUnpublishedChanges: current.status === 'published',
    version: version + 1,
    updatedAt: store.now().toISOString(),
  };
  store.state.tours = store.state.tours.map((item) => (item.id === saved.id ? saved : item));
  record(store, {
    action: 'update',
    entity: 'tour',
    entityId: saved.id,
    entityLabel: listing.code,
    changes: [],
  });
  return saved;
};

const changeTourStatus = (
  store: SampleStore,
  listingId: string,
  request: ChangeTourStatusRequest,
): StaffTour => {
  const { version, status } = parseInput(changeTourStatusRequestSchema, request);
  const listing = findListing(store, listingId);
  const current = findTour(store, listingId);
  checkVersion(current, version);
  if (status === 'draft' && current.status === 'draft') return current;
  if (status === 'published' && tourGraphProblems(current).length > 0) {
    throw tourRuleBroken('tour_not_walkable');
  }
  const at = store.now().toISOString();
  const saved: StaffTour = {
    ...current,
    status,
    hasUnpublishedChanges: false,
    version: version + 1,
    publishedAt: status === 'published' ? at : current.publishedAt,
    updatedAt: at,
  };
  store.state.tours = store.state.tours.map((item) => (item.id === saved.id ? saved : item));
  if (status === 'published') store.state.publishedTours.set(listingId, saved);
  else store.state.publishedTours.delete(listingId);
  record(store, {
    action: status === 'published' ? 'publish' : 'change_status',
    entity: 'tour',
    entityId: saved.id,
    entityLabel: listing.code,
    changes: [{ field: 'status', before: current.status, after: status }],
  });
  return saved;
};

export const sampleToursApi = (
  store: SampleStore,
): Pick<StaffApi, 'getTour' | 'saveTour' | 'changeTourStatus'> => ({
  getTour: (listingId, options) =>
    answer(store, options, () => {
      ensureSeesHouse(store, findListing(store, listingId));
      return store.state.tours.find((tour) => tour.listingId === listingId) ?? null;
    }),
  saveTour: (listingId, request, options) =>
    answer(store, options, () => {
      ensureWorksOnMedia(store, findListing(store, listingId));
      return saveTour(store, listingId, request);
    }),
  changeTourStatus: (listingId, request, options) =>
    answer(store, options, () => {
      ensurePublishes(store);
      return changeTourStatus(store, listingId, request);
    }),
});
