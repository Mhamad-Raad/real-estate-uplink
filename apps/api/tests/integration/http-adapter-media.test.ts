import { createHttpApi } from '@uplink/api-client/http';
import {
  describeStaffMediaContract,
  type MediaContractWorld,
  sendAgreement,
} from '@uplink/api-client/testing';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll } from 'vitest';
import { browserFetch } from '../support/browser-fetch.ts';
import { TEST_ADDRESSES } from '../support/in-memory-app.ts';
import { houseIn } from '../support/listing-database.ts';
import { mediaDatabase } from '../support/media-database.ts';
import { startMinio, type Minio } from '../support/minio.ts';
import { cameraJpeg } from '../support/test-images.ts';

// The media suite the sample adapter passes, run by the HTTP adapter against the real API, with
// the bytes going to a real storage through its signed links.

let minio: Minio;
let env: Awaited<ReturnType<typeof mediaDatabase>>;
beforeAll(async () => {
  minio = await startMinio();
  env = await mediaDatabase('http_adapter_media', minio);
});
afterAll(async () => {
  await env.close();
  await minio.stop();
});

const apiAs = (role: 'owner' | 'viewer') => {
  const origin = TEST_ADDRESSES.DASHBOARD_ORIGIN;
  return createHttpApi({
    baseUrl: origin,
    fetch: browserFetch(env.app, { origin, extra: { 'X-Test-Staff': role } }),
    storageFetch: (url, init) => fetch(url, init),
  }).staff;
};

describeStaffMediaContract('http on the API and its storage', () => {
  const staff = apiAs('owner');
  const house = () =>
    staff.createListing(houseIn('Upload house'), { idempotencyKey: randomUUID() });
  const world: MediaContractWorld = {
    staff,
    viewer: apiAs('viewer'),
    house,
    houseWithAgreement: async () => {
      const { id } = await house();
      await sendAgreement(world, id);
      return staff.getListing(id);
    },
    photo: async () =>
      new Blob([Uint8Array.from(await cameraJpeg(1200, 800))], { type: 'image/jpeg' }),
    document: () => Promise.resolve(new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' })),
    settle: (mediaId) => env.worker.processMedia(mediaId),
  };
  return Promise.resolve(world);
});
