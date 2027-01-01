import type { Background } from '../../../shared/kernel/background.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { isPrivateKind, mediaSnapshot, type ContentType, type Media } from '../domain/media.ts';
import { ensureListingTakesFiles } from '../domain/media-rules.ts';
import {
  ensureUploadAllowed,
  missingParts,
  planParts,
  rawKeyOf,
  UPLOAD_LINK_SECONDS,
} from '../domain/upload-rules.ts';
import { ensureCanWork } from './media-access.ts';
import type { MediaListing, MediaListings, MediaRepository, UploadStorage } from './ports.ts';

export type StartUploadDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly storage: UploadStorage;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
  readonly background: Background;
};

export type StartUploadInput = {
  readonly listingId: string;
  readonly kind: 'photo' | 'panorama' | 'document';
  readonly contentType: ContentType;
  readonly bytes: number;
};

export type StartedUpload = {
  readonly media: Media;
  readonly partSize: number;
  readonly parts: readonly { readonly number: number; readonly url: string }[];
  readonly expiresAt: Date;
};

/** Whether this member may send this file to this house now. */
const ensureMayStart = async (
  { media }: StartUploadDependencies,
  context: StaffContext,
  input: StartUploadInput,
  listing: MediaListing | null,
) => {
  if (listing === null) throw new NotFoundError('listing');
  ensureCanWork(context.actor, input.kind, listing);
  ensureListingTakesFiles(listing.status);
  ensureUploadAllowed(input, await media.countActive(input.listingId, input.kind));
};

export type OpenedUpload = {
  readonly id: string;
  readonly storageKey: string;
  readonly uploadId: string;
};

/** Writes the file's row and its audit entry, on the open unit of work, the house locked. */
export const insertUpload = async (
  { media, audit }: Pick<StartUploadDependencies, 'media' | 'audit'>,
  context: StaffContext,
  input: StartUploadInput,
  opened: OpenedUpload,
): Promise<Media> => {
  const inserted = await media.insert({
    ...opened,
    listingId: input.listingId,
    kind: input.kind,
    contentType: input.contentType,
    bytes: input.bytes,
    sortOrder: await media.nextSortOrder(input.listingId, input.kind),
    isPrivate: isPrivateKind(input.kind),
  });
  await audit.recordStaffWrite(context, {
    action: 'media.upload.start',
    entity: 'media',
    entityId: inserted.id,
    before: null,
    after: mediaSnapshot(inserted),
  });
  return inserted;
};

/**
 * Opens an upload in the storage, has `record` write its row (in a unit of work of its own: the
 * storage is never asked inside one), and answers one signed link per part, valid for 15 minutes.
 * The caller checks first who may send what.
 */
export const openUpload = async (
  {
    media,
    storage,
    clock,
    background,
  }: Pick<StartUploadDependencies, 'media' | 'storage' | 'clock' | 'background'>,
  input: StartUploadInput,
  record: (opened: OpenedUpload) => Promise<Media>,
): Promise<StartedUpload> => {
  const id = await media.newId();
  const storageKey = rawKeyOf(input.listingId, id);
  const uploadId = await storage.start(storageKey, input.contentType);
  const created = await record({ id, storageKey, uploadId }).catch((error: unknown) => {
    // No row points at the upload the storage opened: throw it away.
    background.run('media.abortUpload', () => storage.abort(storageKey, uploadId));
    throw error;
  });
  const parts = await storage.signParts(
    storageKey,
    uploadId,
    missingParts(input.bytes, []),
    UPLOAD_LINK_SECONDS,
  );
  const expiresAt = new Date(clock.now().getTime() + UPLOAD_LINK_SECONDS * 1000);
  return { media: created, partSize: planParts(input.bytes).partSize, parts, expiresAt };
};

/**
 * Starts sending a file of a house straight to the private bucket: the API picks the key, the
 * type and each part's exact size are signed, and the size is checked again against the storage's
 * own parts when the upload is finished. What may have changed while the storage opened the upload
 * is checked again under the house lock.
 */
export const createStartUpload =
  (dependencies: StartUploadDependencies) =>
  async (context: StaffContext, input: StartUploadInput): Promise<StartedUpload> => {
    const { listings, transactions } = dependencies;
    await ensureMayStart(dependencies, context, input, await listings.find(input.listingId));
    return openUpload(dependencies, input, (opened) =>
      transactions.run(async () => {
        const listing = await listings.lockForMedia(input.listingId);
        await ensureMayStart(dependencies, context, input, listing);
        return insertUpload(dependencies, context, input, opened);
      }),
    );
  };
