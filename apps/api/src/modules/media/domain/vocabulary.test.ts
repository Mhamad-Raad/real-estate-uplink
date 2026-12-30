import {
  DOCUMENTS_PER_LISTING,
  listingStatusSchema,
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  mediaContentTypeSchema,
  mediaFailureSchema,
  mediaKindSchema,
  mediaRuleCodes,
  mediaStatusSchema,
  MIN_PHOTOS_TO_PUBLISH,
  PHOTO_LIMITS,
  TOUR_LIMITS,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { CONTENT_TYPES, MEDIA_FAILURES, MEDIA_KINDS, MEDIA_STATUSES } from './media.ts';
import { MEDIA_RULES } from './media-errors.ts';
import { MIN_PHOTOS_ON_MARKET, ON_MARKET_STATUSES } from './media-rules.ts';
import { MAX_FILES, UPLOAD_LIMITS } from './upload-rules.ts';

// The domain writes these out because it imports no package; these tests keep them in step with
// the contracts the dashboard uses.

describe('the media vocabulary', () => {
  it('has the contracts enums', () => {
    expect(MEDIA_KINDS).toEqual(mediaKindSchema.options);
    expect(MEDIA_STATUSES).toEqual(mediaStatusSchema.options);
    expect(MEDIA_FAILURES).toEqual(mediaFailureSchema.options);
    expect(CONTENT_TYPES).toEqual(mediaContentTypeSchema.options);
    expect(MEDIA_RULES).toEqual(mediaRuleCodes);
  });

  it('has the contracts upload limits', () => {
    for (const kind of MEDIA_KINDS) {
      expect(UPLOAD_LIMITS[kind].types).toEqual(MEDIA_TYPES[kind]);
      expect(UPLOAD_LIMITS[kind].maxBytes).toBe(MEDIA_MAX_BYTES[kind]);
    }
    expect(MAX_FILES.photo).toBe(PHOTO_LIMITS.perListing);
    expect(MAX_FILES.document).toBe(DOCUMENTS_PER_LISTING);
    expect(MAX_FILES.panorama).toBe(TOUR_LIMITS.scenes);
  });

  it('has the publish minimum and the statuses on the market', () => {
    expect(MIN_PHOTOS_ON_MARKET).toBe(MIN_PHOTOS_TO_PUBLISH);
    for (const status of ON_MARKET_STATUSES) {
      expect(listingStatusSchema.options).toContain(status);
    }
  });
});
