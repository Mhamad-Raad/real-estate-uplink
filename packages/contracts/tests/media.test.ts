import { describe, expect, it } from 'vitest';
import {
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  mediaContentTypeSchema,
  mediaUploadLinksSchema,
  startAgreementUploadRequestSchema,
  startMediaUploadRequestSchema,
} from '../src/index.ts';

describe('media upload shapes', () => {
  it('name only content types the schema knows', () => {
    for (const types of Object.values(MEDIA_TYPES)) {
      for (const type of types) expect(mediaContentTypeSchema.safeParse(type).success).toBe(true);
    }
  });

  it('allow new links for no part at all, when everything is sent', () => {
    const links = { partSize: 8, expiresAt: '2026-12-25T10:00:00.000Z' };
    const part = { number: 1, url: 'https://storage.example.com/raw' };
    expect(mediaUploadLinksSchema.safeParse({ ...links, parts: [] }).success).toBe(true);
    expect(mediaUploadLinksSchema.safeParse({ ...links, parts: [part] }).success).toBe(true);
    const wrong = { ...part, number: 0 };
    expect(mediaUploadLinksSchema.safeParse({ ...links, parts: [wrong] }).success).toBe(false);
  });

  it('refuse an empty file and one over the largest size', () => {
    const photo = { kind: 'photo', contentType: 'image/jpeg' } as const;
    expect(startMediaUploadRequestSchema.safeParse({ ...photo, bytes: 0 }).success).toBe(false);
    expect(
      startMediaUploadRequestSchema.safeParse({ ...photo, bytes: MEDIA_MAX_BYTES.panorama + 1 })
        .success,
    ).toBe(false);
    expect(
      startAgreementUploadRequestSchema.safeParse({
        contentType: 'application/pdf',
        bytes: MEDIA_MAX_BYTES.document + 1,
      }).success,
    ).toBe(false);
  });

  it('take documents only through the agreement upload', () => {
    const document = { kind: 'document', contentType: 'application/pdf', bytes: 10 };
    expect(startMediaUploadRequestSchema.safeParse(document).success).toBe(false);
  });
});
