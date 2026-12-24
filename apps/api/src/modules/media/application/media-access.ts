import { NotFoundError } from '../../../shared/kernel/errors.ts';
import {
  can,
  ensureCan,
  type Actor,
  type Resource,
  type StaffAction,
} from '../../../shared/kernel/permissions/index.ts';
import type { Media, MediaKind } from '../domain/media.ts';
import type { MediaListing, MediaListings, MediaRepository } from './ports.ts';

/**
 * Photos and rooms are media work (photographers too, on their own houses). The owner agreement
 * holds the owner's personal data: only those who edit houses send, open or remove it.
 */
export const actionFor = (kind: MediaKind): StaffAction =>
  kind === 'document' ? 'listing.edit' : 'media.upload';

export const resourceOf = (listing: MediaListing): Resource => ({
  assigneeId: listing.photographerId,
});

export const ensureCanWork = (actor: Actor, kind: MediaKind, listing: MediaListing) => {
  ensureCan(actor, actionFor(kind), resourceOf(listing));
};

/** Whether the actor may see the house's documents in a list. */
export const canSeeDocuments = (actor: Actor, listing: MediaListing) =>
  can(actor, 'listing.edit', resourceOf(listing));

export type Locked = { readonly media: Media; readonly listing: MediaListing };

/**
 * Finds the file, locks its house, then reads the file again: every media write takes the house
 * first, so what is read after the lock stays true until the unit of work ends.
 */
export const loadLocked = async (
  repository: MediaRepository,
  listings: MediaListings,
  mediaId: string,
): Promise<Locked> => {
  const found = await repository.findById(mediaId);
  if (found === null) throw new NotFoundError('media');
  const listing = await listings.lockForMedia(found.listingId);
  const media = listing === null ? null : await repository.findById(mediaId);
  if (listing === null || media === null) throw new NotFoundError('media');
  return { media, listing };
};
