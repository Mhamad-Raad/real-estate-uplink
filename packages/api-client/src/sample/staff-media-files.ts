import {
  type MediaKind,
  type MediaRuleCode,
  type StaffListing,
  type StaffMedia,
} from '@uplink/contracts';
import { samplePhoto } from '@uplink/contracts/samples';
import { photoFilesOf } from './staff-listing-photos.ts';
import { stamped } from './staff-listing-prices.ts';
import { ensureEditsHouses, ensureWorksOnMedia } from './staff-listing-view.ts';
import { findListing, replaceListing } from './staff-listings.ts';
import { notFound, sampleError, type SampleStore, type SampleUpload } from './store.ts';

/** A file is still being processed the first time it is looked at, and done the second. */
const LOOKS_UNTIL_DONE = 2;

export const broken = (rule: MediaRuleCode) =>
  sampleError('VALIDATION_FAILED', `Media rule broken: ${rule}`, { rule });

/** The sample houses' own agreements have no file behind them, only the id the house names. */
const agreementOf = ({
  id,
  ownerAgreementMediaId,
  createdAt,
  updatedAt,
}: StaffListing): StaffMedia[] =>
  ownerAgreementMediaId === null
    ? []
    : [
        {
          id: ownerAgreementMediaId,
          listingId: id,
          kind: 'document',
          status: 'ready',
          failure: null,
          contentType: null,
          bytes: null,
          width: null,
          height: null,
          sortOrder: 0,
          placeholder: null,
          variants: [],
          createdAt,
          updatedAt,
        },
      ];

export const filesOf = (store: SampleStore, house: StaffListing): StaffMedia[] => {
  const sent = [...store.state.uploads.values()]
    .map(({ media }) => media)
    .filter(({ listingId }) => listingId === house.id);
  const sentIds = new Set(sent.map(({ id }) => id));
  const own = [...photoFilesOf(house), ...agreementOf(house)].filter(({ id }) => !sentIds.has(id));
  return [...own, ...sent];
};

/** Photos are for photographers too, on their own houses; the agreement only for who edits houses. */
export const ensureWorksOnFile = (store: SampleStore, house: StaffListing, kind: MediaKind) => {
  if (kind === 'document') ensureEditsHouses(store);
  else ensureWorksOnMedia(store, house);
};

const ensureWorksOn = (store: SampleStore, { listingId, kind }: StaffMedia) => {
  ensureWorksOnFile(store, findListing(store, listingId), kind);
};

export const findUpload = (store: SampleStore, id: string): SampleUpload => {
  const upload = store.state.uploads.get(id);
  if (upload === undefined) throw notFound('The file');
  ensureWorksOn(store, upload.media);
  return upload;
};

export const findFile = (store: SampleStore, id: string): StaffMedia => {
  const file = store.state.listings
    .flatMap((house) => filesOf(store, house))
    .find((media) => media.id === id);
  if (file === undefined) throw notFound('The file');
  ensureWorksOn(store, file);
  return file;
};

/** What the worker does: a sent photo joins the house, and a newer agreement becomes its own. */
const finish = (store: SampleStore, { media }: SampleUpload): StaffMedia => {
  const house = findListing(store, media.listingId);
  // A room: its import builds the tour once every room is ready.
  if (media.kind === 'panorama') return { ...media, status: 'ready' };
  if (media.kind === 'document') {
    replaceListing(store, stamped(store, house, { ...house, ownerAgreementMediaId: media.id }));
    return { ...media, status: 'ready' };
  }
  // Nothing is really stored, so one of the sample photos stands in for the picture sent.
  const photo = { ...samplePhoto(media.id, house.photos.length, 0), id: media.id };
  replaceListing(store, stamped(store, house, { ...house, photos: [...house.photos, photo] }));
  return { ...media, ...photo, status: 'ready' };
};

/** Moves the files being processed one look further. */
export const lookAtFiles = (store: SampleStore, listingId: string) => {
  for (const [id, upload] of store.state.uploads) {
    if (upload.media.listingId !== listingId || upload.media.status !== 'processing') continue;
    const looks = upload.looks + 1;
    const media = looks < LOOKS_UNTIL_DONE ? upload.media : finish(store, upload);
    store.state.uploads.set(id, { ...upload, media, looks });
  }
};
