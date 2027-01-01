import {
  type ChangeTourStatusRequest,
  type SaveTourRequest,
  type StaffTour,
  changeTourStatusRequestSchema,
  saveTourRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import { ensureSeesHouse, ensureWorksOnMedia } from './staff-listing-view.ts';
import { findListing, replaceListing } from './staff-listings.ts';
import { type SampleStore, answer, checkVersion, notFound, parseInput, record } from './store.ts';

const saveTour = (store: SampleStore, listingId: string, request: SaveTourRequest): StaffTour => {
  const { version, tour } = parseInput(saveTourRequestSchema, request);
  const listing = findListing(store, listingId);
  const current = store.state.tours.find((item) => item.listingId === listingId);
  if (current) checkVersion(current, version);
  const at = store.now().toISOString();
  const saved: StaffTour = current
    ? {
        ...current,
        ...tour,
        hasUnpublishedChanges: current.status === 'published',
        version: version + 1,
        updatedAt: at,
      }
    : {
        ...tour,
        id: store.newId('tour'),
        listingId,
        status: 'draft',
        hasUnpublishedChanges: false,
        version: 1,
        publishedAt: null,
        updatedAt: at,
      };
  store.state.tours = [saved, ...store.state.tours.filter((item) => item.id !== saved.id)];
  if (listing.tourId !== saved.id) replaceListing(store, { ...listing, tourId: saved.id });
  record(store, {
    action: 'update',
    entity: 'tour',
    entityId: saved.id,
    entityLabel: listing.code,
    changes: [],
  });
  return saved;
};

const findTour = (store: SampleStore, listingId: string) => {
  const tour = store.state.tours.find((item) => item.listingId === listingId);
  if (!tour) throw notFound('The tour');
  return tour;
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
      ensureWorksOnMedia(store, findListing(store, listingId));
      return changeTourStatus(store, listingId, request);
    }),
});
