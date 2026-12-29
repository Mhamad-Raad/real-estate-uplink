import type { Media } from '../../src/modules/media/domain/media.ts';

export const MEDIA_AT = new Date('2026-12-24T10:00:00.000Z');
export const LISTING_ID = '00000000-0000-7000-8000-00000000a001';

let next = 0;
/** A fresh time-ordered-looking uuid for a test file. */
export const mediaId = () => {
  next += 1;
  return `00000000-0000-7000-8000-${next.toString(16).padStart(12, '0')}`;
};

/** A photo of `LISTING_ID`; pass what the test is about. */
export const mediaOf = (changes: Partial<Media> = {}): Media => {
  const id = changes.id ?? mediaId();
  const listingId = changes.listingId ?? LISTING_ID;
  return {
    id,
    listingId,
    kind: 'photo',
    status: 'ready',
    failure: null,
    contentType: 'image/jpeg',
    bytes: 1000,
    width: 1600,
    height: 1200,
    sortOrder: 0,
    placeholder: null,
    variants: [],
    tiles: null,
    storageKey: `raw/${listingId}/${id}`,
    uploadId: null,
    documentKey: null,
    checksum: null,
    isPrivate: false,
    createdAt: MEDIA_AT,
    updatedAt: MEDIA_AT,
    ...changes,
  };
};
