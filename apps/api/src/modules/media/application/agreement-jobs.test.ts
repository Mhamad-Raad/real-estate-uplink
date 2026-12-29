import { describe, expect, it } from 'vitest';
import { LISTING_ID, MEDIA_AT, mediaOf } from '../../../../tests/support/media-fixtures.ts';
import {
  bodyOf,
  inMemoryMedia,
  JPEG_HEAD,
  PDF_HEAD,
  queued,
} from '../../../../tests/support/media-use-cases.ts';

describe('processing an agreement', () => {
  it('keeps a PDF private and makes it the current agreement', async () => {
    const env = inMemoryMedia();
    const older = mediaOf({ kind: 'document', isPrivate: true });
    env.store.addMedia(older);
    env.store.addListing({ id: LISTING_ID, ownerAgreementMediaId: older.id });
    const pdf = queued(
      env,
      { kind: 'document', contentType: 'application/pdf', isPrivate: true },
      bodyOf(PDF_HEAD),
    );
    await env.worker.processMedia(pdf.id);
    const ready = env.store.file(pdf.id);
    expect(ready?.documentKey).toMatch(
      new RegExp(`^private/media/${pdf.id}/[0-9a-f]{16}/document\\.pdf$`),
    );
    expect(env.files.privateObjects.get(ready?.documentKey ?? '')?.contentType).toBe(
      'application/pdf',
    );
    expect(env.files.publicObjects.size).toBe(0);
    expect(env.store.listing(LISTING_ID).ownerAgreementMediaId).toBe(pdf.id);
    expect(env.store.state.audit.at(-1)).toMatchObject({
      action: 'listing.agreement.replace',
      before: { ownerAgreementMediaId: older.id },
      after: { ownerAgreementMediaId: pdf.id },
    });
  });

  it('keeps the newer agreement when an older one finishes last', async () => {
    const env = inMemoryMedia();
    const pdf = { kind: 'document', contentType: 'application/pdf', isPrivate: true } as const;
    const older = queued(env, pdf, bodyOf(PDF_HEAD));
    const sentLater = new Date(MEDIA_AT.getTime() + 60_000);
    const newer = queued(env, { ...pdf, createdAt: sentLater }, bodyOf(PDF_HEAD));
    await env.worker.processMedia(newer.id);
    await env.worker.processMedia(older.id);
    expect(env.store.file(older.id)?.status).toBe('ready');
    expect(env.store.listing(LISTING_ID).ownerAgreementMediaId).toBe(newer.id);
    const replaced = env.store.state.audit.filter(
      ({ action }) => action === 'listing.agreement.replace',
    );
    expect(replaced).toHaveLength(1);
  });

  it('refuses a scan with too many pixels by name', async () => {
    const env = inMemoryMedia();
    env.images.size = { width: 10_000, height: 10_000 };
    const scan = queued(env, { kind: 'document', isPrivate: true }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(scan.id);
    expect(env.store.file(scan.id)).toMatchObject({ failure: 'image_too_large' });
  });

  it('re-encodes a scanned image to JPEG', async () => {
    const env = inMemoryMedia();
    const scan = queued(env, { kind: 'document', isPrivate: true }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(scan.id);
    const key = env.store.file(scan.id)?.documentKey ?? '';
    expect(key).toMatch(/document\.jpg$/);
    expect(new TextDecoder().decode(env.files.privateObjects.get(key)?.body)).toBe('scan');
  });
});
