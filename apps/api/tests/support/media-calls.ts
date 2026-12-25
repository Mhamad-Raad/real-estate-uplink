import { mediaUploadSchema } from '@uplink/contracts';
import { expect } from 'vitest';
import type { mediaDatabase } from './media-database.ts';

/** What a browser and the worker do with uploads, on a test file's own app. */
export const mediaCalls = (env: () => Awaited<ReturnType<typeof mediaDatabase>>) => {
  type Kind = 'photo' | 'panorama';

  const startUpload = async (listingId: string, body: Uint8Array, kind: Kind = 'photo') => {
    const res = await env().send('POST', `/v1/staff/listings/${listingId}/media/uploads`, 'owner', {
      kind,
      contentType: 'image/jpeg',
      bytes: body.byteLength,
    });
    expect(res.status).toBe(201);
    return mediaUploadSchema.parse(await res.json());
  };

  /** Sends the parts as the browser does: straight to storage, through the signed links. */
  const sendParts = async (
    upload: { partSize: number; parts: { url: string }[] },
    body: Uint8Array,
  ) => {
    for (const [index, part] of upload.parts.entries()) {
      const chunk = body.subarray(index * upload.partSize, (index + 1) * upload.partSize);
      const res = await fetch(part.url, { method: 'PUT', body: Uint8Array.from(chunk) });
      expect(res.status, await res.text()).toBe(200);
    }
  };

  const complete = (id: string) =>
    env().send('POST', `/v1/staff/media/${id}/complete`, 'owner', {});

  /** Takes the next job of a queue, as the worker would, and settles it. */
  const nextJob = async (queue: string) => {
    const [job] = await env().boss.fetch<{ mediaId: string }>(queue);
    if (job !== undefined) await env().boss.complete(queue, job.id);
    return job;
  };
  return { startUpload, sendParts, complete, nextJob };
};
