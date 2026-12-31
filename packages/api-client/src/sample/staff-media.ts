import {
  DOCUMENTS_PER_LISTING,
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  type MediaContentType,
  type MediaKind,
  type MediaUpload,
  MIN_PHOTOS_TO_PUBLISH,
  PHOTO_LIMITS,
  type StaffListing,
  type StaffMedia,
  startAgreementUploadRequestSchema,
  startMediaUploadRequestSchema,
} from '@uplink/contracts';
import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';
import type { SendPartOptions, StaffMediaApi } from '../port.ts';
import { stamped } from './staff-listing-prices.ts';
import { editsHouses, ensureSeesHouse } from './staff-listing-view.ts';
import { findListing, replaceListing } from './staff-listings.ts';
import {
  broken,
  ensureWorksOnFile,
  filesOf,
  findFile,
  findUpload,
  lookAtFiles,
} from './staff-media-files.ts';
import { answer, parseInput, type SampleStore, type SampleUpload, wait } from './store.ts';

const PART_BYTES = 1024 * 1024;
const LINK_MS = 15 * 60 * 1000;
/** An upload not finished this long after it began takes no more parts. */
const EXPIRES_AFTER_MS = 4 * LINK_MS;
const LINK = new RegExp(`^${SAMPLE_MEDIA_ORIGIN}/uploads/([^/]+)/(\\d+)$`);

const partsOf = (bytes: number) =>
  Array.from({ length: Math.ceil(bytes / PART_BYTES) }, (_, index) => index + 1);

const linksFor = (store: SampleStore, { media, parts }: SampleUpload) => ({
  partSize: PART_BYTES,
  parts: partsOf(media.bytes ?? 0)
    .filter((number) => !parts.has(number))
    .map((number) => ({
      number,
      url: `${SAMPLE_MEDIA_ORIGIN}/uploads/${media.id}/${String(number)}`,
    })),
  expiresAt: new Date(store.now().getTime() + LINK_MS).toISOString(),
});

type Sent = {
  readonly kind: MediaKind;
  readonly contentType: MediaContentType;
  readonly bytes: number;
};

const ensureAllowed = (store: SampleStore, house: StaffListing, sent: Sent) => {
  ensureWorksOnFile(store, house, sent.kind);
  if (house.status === 'archived') throw broken('listing_archived');
  const types: readonly MediaContentType[] = MEDIA_TYPES[sent.kind];
  if (!types.includes(sent.contentType)) throw broken('type_not_allowed');
  if (sent.bytes > MEDIA_MAX_BYTES[sent.kind]) throw broken('file_too_large');
  const sameKind = filesOf(store, house).filter(
    ({ kind, status }) => kind === sent.kind && status !== 'failed',
  );
  const limit = sent.kind === 'document' ? DOCUMENTS_PER_LISTING : PHOTO_LIMITS.perListing;
  if (sameKind.length >= limit) throw broken('too_many_files');
};

const start = (store: SampleStore, listingId: string, sent: Sent): MediaUpload => {
  const house = findListing(store, listingId);
  ensureAllowed(store, house, sent);
  return openUpload(store, house, sent);
};

/** Takes a file for the house. The caller checked its own rules: a tour import has others. */
export const openUpload = (store: SampleStore, house: StaffListing, sent: Sent): MediaUpload => {
  const at = store.now().toISOString();
  const media: StaffMedia = {
    ...sent,
    id: store.newId('media'),
    listingId: house.id,
    status: 'uploading',
    failure: null,
    width: null,
    height: null,
    sortOrder: filesOf(store, house).length,
    placeholder: null,
    variants: [],
    createdAt: at,
    updatedAt: at,
  };
  const upload = { media, parts: new Map<number, Blob>(), looks: 0 };
  store.state.uploads.set(media.id, upload);
  return { media, ...linksFor(store, upload) };
};

const findOpenUpload = (store: SampleStore, id: string) => {
  const upload = findUpload(store, id);
  if (upload.media.status !== 'uploading') throw broken('not_uploading');
  return upload;
};

const renew = (store: SampleStore, id: string) => {
  const upload = findOpenUpload(store, id);
  const age = store.now().getTime() - Date.parse(upload.media.createdAt);
  if (age >= EXPIRES_AFTER_MS) throw broken('upload_expired');
  return linksFor(store, upload);
};

const receive = (store: SampleStore, url: string, part: Blob) => {
  const [, id = '', number = ''] = LINK.exec(url) ?? [];
  const upload = findUpload(store, id);
  const parts = new Map(upload.parts).set(Number(number), part);
  store.state.uploads.set(id, { ...upload, parts });
};

const complete = (store: SampleStore, id: string): StaffMedia => {
  const upload = findOpenUpload(store, id);
  if (linksFor(store, upload).parts.length > 0) throw broken('upload_incomplete');
  const media: StaffMedia = { ...upload.media, status: 'processing' };
  store.state.uploads.set(id, { ...upload, media, looks: 0 });
  return media;
};

const list = (store: SampleStore, listingId: string): StaffMedia[] => {
  ensureSeesHouse(store, findListing(store, listingId));
  lookAtFiles(store, listingId);
  const files = filesOf(store, findListing(store, listingId));
  return editsHouses(store) ? files : files.filter(({ kind }) => kind !== 'document');
};

const retry = (store: SampleStore, id: string): StaffMedia => {
  if (findFile(store, id).failure !== 'processing_failed') throw broken('not_retryable');
  const upload = findUpload(store, id);
  const media: StaffMedia = { ...upload.media, status: 'processing', failure: null };
  store.state.uploads.set(id, { ...upload, media, looks: 0 });
  return media;
};

const remove = (store: SampleStore, id: string) => {
  const file = findFile(store, id);
  const house = findListing(store, file.listingId);
  if (house.ownerAgreementMediaId === id) throw broken('agreement_in_use');
  const photos = house.photos.filter((photo) => photo.id !== id);
  const wasShown = photos.length < house.photos.length;
  const isOnMarket = house.status === 'published' || house.status === 'reserved';
  if (wasShown && isOnMarket && photos.length < MIN_PHOTOS_TO_PUBLISH) {
    throw broken('photos_below_minimum');
  }
  store.state.uploads.delete(id);
  if (wasShown) replaceListing(store, stamped(store, house, { ...house, photos }));
};

const SAMPLE_DOCUMENT = '%PDF-1.4\n% A sample agreement with no text.\n';

const read = (store: SampleStore, id: string): Blob => {
  const file = findFile(store, id);
  if (file.kind !== 'document' || file.status !== 'ready') throw broken('not_a_document');
  const parts = store.state.uploads.get(id)?.parts;
  if (parts === undefined) return new Blob([SAMPLE_DOCUMENT], { type: 'application/pdf' });
  const inOrder = [...parts].sort(([a], [b]) => a - b).map(([, part]) => part);
  return new Blob(inOrder, { type: file.contentType ?? 'application/pdf' });
};

const PROGRESS_STEPS = 4;

/** Reports the part in steps, so the progress shows as it will on a real line. */
const send = async (
  store: SampleStore,
  url: string,
  part: Blob,
  { signal, onProgress }: SendPartOptions = {},
) => {
  for (let step = 1; step < PROGRESS_STEPS; step += 1) {
    await wait(store.runtime.latencyMs, signal);
    onProgress?.(Math.floor((part.size * step) / PROGRESS_STEPS));
  }
  await answer(store, { ...(signal !== undefined && { signal }) }, () => {
    receive(store, url, part);
  });
  onProgress?.(part.size);
};

/** The files of a house, kept in memory: sent, processed and removed by the API's rules. */
export const sampleMediaApi = (store: SampleStore): StaffMediaApi => ({
  listListingMedia: (listingId, options) => answer(store, options, () => list(store, listingId)),
  startMediaUpload: (listingId, request, options) =>
    answer(store, options, () =>
      start(store, listingId, parseInput(startMediaUploadRequestSchema, request)),
    ),
  startAgreementUpload: (listingId, request, options) =>
    answer(store, options, () => {
      const sent = parseInput(startAgreementUploadRequestSchema, request);
      return start(store, listingId, { kind: 'document', ...sent });
    }),
  renewUploadLinks: (mediaId, options) => answer(store, options, () => renew(store, mediaId)),
  sendUploadPart: (url, part, options) => send(store, url, part, options),
  completeUpload: (mediaId, options) => answer(store, options, () => complete(store, mediaId)),
  retryMedia: (mediaId, options) => answer(store, options, () => retry(store, mediaId)),
  removeMedia: (mediaId, options) =>
    answer(store, options, () => {
      remove(store, mediaId);
    }),
  readDocument: (mediaId, options) => answer(store, options, () => read(store, mediaId)),
});
