import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { ensureUploading } from '../domain/media-rules.ts';
import { linkSecondsLeft, missingParts, planParts } from '../domain/upload-rules.ts';
import { ensureCanWork } from './media-access.ts';
import type { MediaListings, MediaRepository, UploadStorage } from './ports.ts';
import type { StartedUpload } from './start-upload.ts';
import { openUploadOf, sentParts } from './upload-parts.ts';

export type RenewUploadDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly storage: UploadStorage;
  readonly clock: Clock;
};

export type RenewedUpload = Omit<StartedUpload, 'media'>;

/**
 * New links for the parts the storage does not have yet, for an upload whose links ran out on a
 * slow line. No parts back means everything is sent and the upload can be finished. Writes
 * nothing, so it leaves no audit entry; the links never outlive the upload.
 */
export const createRenewUpload =
  ({ media, listings, storage, clock }: RenewUploadDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<RenewedUpload> => {
    const file = await media.findById(mediaId);
    const listing = file === null ? null : await listings.find(file.listingId);
    if (file === null || listing === null) throw new NotFoundError('media');
    ensureCanWork(context.actor, file.kind, listing);
    ensureUploading(file);
    const upload = openUploadOf(file);
    const { partSize } = planParts(upload.bytes);
    const sent = await sentParts(storage, upload);
    const missing = sent === 'joined' ? [] : missingParts(upload.bytes, sent);
    const now = clock.now();
    const seconds = linkSecondsLeft(file.createdAt, now);
    const parts = await storage.signParts(upload.key, upload.uploadId, missing, seconds);
    return { partSize, parts, expiresAt: new Date(now.getTime() + seconds * 1000) };
  };
