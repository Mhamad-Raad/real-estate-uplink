import { MediaRuleError } from './media-errors.ts';
import type { Media } from './media.ts';

/** A house on the market must keep this many ready photos (PLAN §6, also checked at publish). */
export const MIN_PHOTOS_ON_MARKET = 5;

/** The house statuses customers can see, where the photo minimum holds. */
export const ON_MARKET_STATUSES = ['published', 'reserved'] as const;

const isOnMarket = (listingStatus: string) =>
  (ON_MARKET_STATUSES as readonly string[]).includes(listingStatus);

/** Archived is final: an archived house takes no new files. */
export const ensureListingTakesFiles = (listingStatus: string) => {
  if (listingStatus === 'archived') throw new MediaRuleError('listing_archived');
};

/** Only a file still being sent can be finished. */
export const ensureUploading = (media: Media) => {
  if (media.status !== 'uploading') throw new MediaRuleError('not_uploading');
};

/**
 * Only a file that failed because the worker kept failing can be tried again: a file refused for
 * what it is (its type, its size, its shape) would fail the same way.
 */
export const ensureRetryable = (media: Media) => {
  if (media.status !== 'failed' || media.failure !== 'processing_failed') {
    throw new MediaRuleError('not_retryable');
  }
};

export type RemovalFacts = {
  readonly listingStatus: string;
  readonly isCurrentAgreement: boolean;
  readonly isInTour: boolean;
  /** Ready photos of the house, this one included. */
  readonly readyPhotos: number;
};

/**
 * A file can go unless something depends on it: the house's current agreement is replaced by a
 * new one first, a room used in the tour is taken out of the tour first, and a house on the
 * market keeps its minimum of ready photos.
 */
export const ensureRemovable = (media: Media, facts: RemovalFacts) => {
  if (facts.isCurrentAgreement) throw new MediaRuleError('agreement_in_use');
  if (facts.isInTour) throw new MediaRuleError('panorama_in_tour');
  const countsForMinimum = media.kind === 'photo' && media.status === 'ready';
  if (
    countsForMinimum &&
    isOnMarket(facts.listingStatus) &&
    facts.readyPhotos - 1 < MIN_PHOTOS_ON_MARKET
  ) {
    throw new MediaRuleError('photos_below_minimum');
  }
};

/** A new order names every ready photo of the house, each once, and nothing else. */
export const ensureCompleteOrder = (
  photoIds: readonly string[],
  readyPhotoIds: readonly string[],
) => {
  const ready = new Set(readyPhotoIds);
  const named = new Set(photoIds);
  const complete =
    named.size === photoIds.length &&
    named.size === ready.size &&
    photoIds.every((id) => ready.has(id));
  if (!complete) throw new MediaRuleError('photo_order_incomplete');
};

/**
 * The agreement sent last is the current one, whichever the worker finishes last: an older file
 * tried again never takes the place of a newer one.
 */
export const replacesAgreement = (finished: Media, current: Media | null) => {
  if (current === null) return true;
  const later = finished.createdAt.getTime() - current.createdAt.getTime();
  // Ids are time-ordered, so they settle a tie.
  return later === 0 ? finished.id > current.id : later > 0;
};

/** Only documents are opened through a private link. */
export const ensureDocument = (media: Media) => {
  if (media.kind !== 'document' || media.status !== 'ready') {
    throw new MediaRuleError('not_a_document');
  }
};
