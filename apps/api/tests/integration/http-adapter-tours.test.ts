import { createHttpApi } from '@uplink/api-client/http';
import { describeStaffToursContract, type ToursContractWorld } from '@uplink/api-client/testing';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { afterAll, beforeAll } from 'vitest';
import { browserFetch } from '../support/browser-fetch.ts';
import { TEST_ADDRESSES } from '../support/in-memory-app.ts';
import { addPublicHouse, mediaDatabase } from '../support/media-database.ts';
import { startMinio, type Minio } from '../support/minio.ts';
import { roomPack } from '../support/room-packs.ts';

// The tour suite the sample adapter passes, run by the HTTP adapter against the real API: room packs
// go to a real storage and through the worker, and customers read the tour from the public list.

let minio: Minio;
let env: Awaited<ReturnType<typeof mediaDatabase>>;
beforeAll(async () => {
  minio = await startMinio();
  env = await mediaDatabase('http_adapter_tours', minio);
});
afterAll(async () => {
  await env.close();
  await minio.stop();
});

const apiAs = (role: 'owner' | 'agent' | 'viewer') => {
  const origin = TEST_ADDRESSES.DASHBOARD_ORIGIN;
  return createHttpApi({
    baseUrl: origin,
    fetch: browserFetch(env.app, { origin, extra: { 'X-Test-Staff': role } }),
    storageFetch: (url, init) => fetch(url, init),
  });
};

describeStaffToursContract('http on the API, its storage and its worker', () => {
  const { staff: owner, public: customer } = apiAs('owner');
  const world: ToursContractWorld = {
    owner,
    agent: apiAs('agent').staff,
    viewer: apiAs('viewer').staff,
    customer,
    house: async () => owner.getListing(await addPublicHouse(env.db)),
    folder: FIXTURE_XML,
    otherFolder: FIXTURE_XML.replace('start="node2"', 'start="node5"'),
    pack: async () => new Blob([Uint8Array.from(await roomPack())]),
    settle: (mediaId) => env.worker.processMedia(mediaId),
  };
  return Promise.resolve(world);
});
