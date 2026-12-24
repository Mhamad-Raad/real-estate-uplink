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
  partSizesOf,
  planParts,
  rawKeyOf,
  UPLOAD_LINK_SECONDS,
} from '../domain/upload-rules.ts';
import { ensureCanWork } from './media-access.ts';
import type { MediaListings, MediaRepository, UploadStorage } from './ports.ts';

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

type OpenedUpload = { key: string; uploadId: string };

const createUpload = async (
  { media, storage }: StartUploadDependencies,
  input: StartUploadInput,
  opened: OpenedUpload[],
) => {
  const id = await media.newId();
  const storageKey = rawKeyOf(input.listingId, id);
  const uploadId = await storage.start(storageKey, input.contentType);
  opened.push({ key: storageKey, uploadId });
  return media.insert({
    id,
    listingId: input.listingId,
    kind: input.kind,
    contentType: input.contentType,
    bytes: input.bytes,
    storageKey,
    uploadId,
    sortOrder: await media.nextSortOrder(input.listingId, input.kind),
    isPrivate: isPrivateKind(input.kind),
  });
};

/**
 * Starts sending a file of a house straight to the private bucket: the API picks the key, the
 * type is signed into the upload, and the size is checked against the storage's own parts when
 * the upload is finished. Answers one signed link per part, valid for 15 minutes.
 */
export const createStartUpload =
  (dependencies: StartUploadDependencies) =>
  async (context: StaffContext, input: StartUploadInput): Promise<StartedUpload> => {
    const { media, listings, storage, audit, transactions, clock, background } = dependencies;
    const opened: OpenedUpload[] = [];
    let created: Media;
    try {
      created = await transactions.run(async () => {
        const listing = await listings.lockForMedia(input.listingId);
        if (listing === null) throw new NotFoundError('listing');
        ensureCanWork(context.actor, input.kind, listing);
        ensureListingTakesFiles(listing.status);
        ensureUploadAllowed(input, await media.countActive(input.listingId, input.kind));
        const inserted = await createUpload(dependencies, input, opened);
        await audit.recordStaffWrite(context, {
          action: 'media.upload.start',
          entity: 'media',
          entityId: inserted.id,
          before: null,
          after: mediaSnapshot(inserted),
        });
        return inserted;
      });
    } catch (error) {
      // The write was undone, so nothing points at the upload the storage opened: throw it away.
      for (const { key, uploadId } of opened) {
        background.run('media.abortUpload', () => storage.abort(key, uploadId));
      }
      throw error;
    }
    const plan = planParts(input.bytes);
    const { uploadId } = created;
    if (uploadId === null) throw new Error('A new upload has no upload id');
    const parts = await storage.signParts(
      created.storageKey,
      uploadId,
      partSizesOf(input.bytes),
      UPLOAD_LINK_SECONDS,
    );
    const expiresAt = new Date(clock.now().getTime() + UPLOAD_LINK_SECONDS * 1000);
    return { media: created, partSize: plan.partSize, parts, expiresAt };
  };
