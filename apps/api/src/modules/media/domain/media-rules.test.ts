import { describe, expect, it } from 'vitest';
import { mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { MediaRuleError } from './media-errors.ts';
import {
  ensureCompleteOrder,
  ensureDocument,
  ensureListingTakesFiles,
  ensureRemovable,
  ensureRetryable,
  ensureUploading,
  type RemovalFacts,
} from './media-rules.ts';

const ruleOf = (call: () => void) => {
  try {
    call();
  } catch (error) {
    if (error instanceof MediaRuleError) return error.rule;
    throw error;
  }
  return null;
};

const facts = (changes: Partial<RemovalFacts> = {}): RemovalFacts => ({
  listingStatus: 'draft',
  isCurrentAgreement: false,
  isInTour: false,
  readyPhotos: 3,
  ...changes,
});

describe('media rules', () => {
  it('take no files for an archived house', () => {
    expect(
      ruleOf(() => {
        ensureListingTakesFiles('archived');
      }),
    ).toBe('listing_archived');
    expect(
      ruleOf(() => {
        ensureListingTakesFiles('published');
      }),
    ).toBeNull();
  });

  it('finish only a file still being sent', () => {
    expect(
      ruleOf(() => {
        ensureUploading(mediaOf({ status: 'uploading' }));
      }),
    ).toBeNull();
    for (const status of ['processing', 'ready'] as const) {
      expect(
        ruleOf(() => {
          ensureUploading(mediaOf({ status }));
        }),
      ).toBe('not_uploading');
    }
  });

  it('try again only a file the worker kept failing on', () => {
    const failed = (failure: 'processing_failed' | 'type_not_allowed') =>
      mediaOf({ status: 'failed', failure });
    expect(
      ruleOf(() => {
        ensureRetryable(failed('processing_failed'));
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureRetryable(failed('type_not_allowed'));
      }),
    ).toBe('not_retryable');
    expect(
      ruleOf(() => {
        ensureRetryable(mediaOf({ status: 'ready' }));
      }),
    ).toBe('not_retryable');
  });

  it('keep the current agreement and rooms in the tour', () => {
    const document = mediaOf({ kind: 'document' });
    expect(
      ruleOf(() => {
        ensureRemovable(document, facts({ isCurrentAgreement: true }));
      }),
    ).toBe('agreement_in_use');
    const room = mediaOf({ kind: 'panorama' });
    expect(
      ruleOf(() => {
        ensureRemovable(room, facts({ isInTour: true }));
      }),
    ).toBe('panorama_in_tour');
    expect(
      ruleOf(() => {
        ensureRemovable(room, facts());
      }),
    ).toBeNull();
  });

  it('keep five ready photos on a house on the market', () => {
    const photo = mediaOf({ kind: 'photo', status: 'ready' });
    for (const listingStatus of ['published', 'reserved']) {
      expect(
        ruleOf(() => {
          ensureRemovable(photo, facts({ listingStatus, readyPhotos: 5 }));
        }),
      ).toBe('photos_below_minimum');
      expect(
        ruleOf(() => {
          ensureRemovable(photo, facts({ listingStatus, readyPhotos: 6 }));
        }),
      ).toBeNull();
    }
    expect(
      ruleOf(() => {
        ensureRemovable(photo, facts({ readyPhotos: 1 }));
      }),
    ).toBeNull();
    const failed = mediaOf({ status: 'failed', failure: 'image_unreadable' });
    expect(
      ruleOf(() => {
        ensureRemovable(failed, facts({ listingStatus: 'published', readyPhotos: 5 }));
      }),
    ).toBeNull();
  });

  it('take an order of every ready photo, each once', () => {
    expect(
      ruleOf(() => {
        ensureCompleteOrder(['b', 'a'], ['a', 'b']);
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureCompleteOrder([], []);
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureCompleteOrder(['a'], ['a', 'b']);
      }),
    ).toBe('photo_order_incomplete');
    expect(
      ruleOf(() => {
        ensureCompleteOrder(['a', 'a'], ['a', 'b']);
      }),
    ).toBe('photo_order_incomplete');
    expect(
      ruleOf(() => {
        ensureCompleteOrder(['a', 'c'], ['a', 'b']);
      }),
    ).toBe('photo_order_incomplete');
    expect(
      ruleOf(() => {
        ensureCompleteOrder(['a', 'b', 'c'], ['a', 'b']);
      }),
    ).toBe('photo_order_incomplete');
  });

  it('open only ready documents', () => {
    expect(
      ruleOf(() => {
        ensureDocument(mediaOf({ kind: 'document' }));
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureDocument(mediaOf({ kind: 'photo' }));
      }),
    ).toBe('not_a_document');
    expect(
      ruleOf(() => {
        ensureDocument(mediaOf({ kind: 'document', status: 'processing' }));
      }),
    ).toBe('not_a_document');
  });
});
