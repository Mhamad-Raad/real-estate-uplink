import {
  type PhotoOrder,
  type ReorderListingPhotosRequest,
  type StaffListing,
  reorderListingPhotosRequestSchema,
} from '@uplink/contracts';
import { stamped } from './staff-listing-prices.ts';
import { type SampleStore, checkVersion, parseInput, record, sampleError } from './store.ts';

type Find = (store: SampleStore, id: string) => StaffListing;
type Replace = (store: SampleStore, listing: StaffListing) => StaffListing;

/** The order as the API answers it: the house's photos as media files, all of them ready. */
const photoOrderOf = ({ id, version, photos, createdAt, updatedAt }: StaffListing): PhotoOrder => ({
  listingId: id,
  version,
  photos: photos.map((photo, sortOrder) => ({
    ...photo,
    listingId: id,
    kind: 'photo',
    status: 'ready',
    failure: null,
    contentType: null,
    bytes: null,
    sortOrder,
    createdAt,
    updatedAt,
  })),
});

/** Puts a house's photos in a new order, given how the sample API finds and replaces a house. */
export const samplePhotoOrder =
  (find: Find, replace: Replace) =>
  (store: SampleStore, id: string, request: ReorderListingPhotosRequest): PhotoOrder => {
    const { version, photoIds } = parseInput(reorderListingPhotosRequestSchema, request);
    const current = find(store, id);
    checkVersion(current, version);
    const byId = new Map(current.photos.map((photo) => [photo.id, photo]));
    const photos = photoIds.flatMap((photoId) => byId.get(photoId) ?? []);
    if (photos.length !== current.photos.length || photoIds.length !== photos.length) {
      throw sampleError('VALIDATION_FAILED', 'Send every photo of the house, each once.', {
        rule: 'photo_order_incomplete',
      });
    }
    if (photos.every((photo, index) => photo.id === current.photos[index]?.id)) {
      return photoOrderOf(current);
    }
    const saved = stamped(store, current, { ...current, photos });
    record(store, {
      action: 'update',
      entity: 'listing',
      entityId: id,
      entityLabel: saved.code,
      changes: [{ field: 'photos', before: null, after: null }],
    });
    return photoOrderOf(replace(store, saved));
  };
