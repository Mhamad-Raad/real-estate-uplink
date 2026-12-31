import { createHttpApi } from '@uplink/api-client/http';
import {
  describeStaffAreasContract,
  describeStaffAuthContract,
  describeStaffListingsContract,
  describeStaffSettingsContract,
} from '@uplink/api-client/testing';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { browserFetch } from '../support/browser-fetch.ts';
import { TEST_ADDRESSES } from '../support/in-memory-app.ts';
import { houseIn, listingDatabase } from '../support/listing-database.ts';
import { mediaRowsOnly } from '../support/media-rows.ts';
import { PHOTOGRAPHER } from '../support/route-database.ts';
import { staffAuthApp } from '../support/staff-auth-app.ts';
import { DASHBOARD, nextCode, staffBrowser } from '../support/staff-browser.ts';

// The same suites the sample adapter passes, run by the HTTP adapter against the real API.

vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });

const PASSWORD = 'a contract pass phrase';

let routes: Awaited<ReturnType<typeof listingDatabase>> | undefined;
beforeAll(async () => {
  routes = await listingDatabase('http_adapter_contract', {
    filesOf: (db) => Promise.resolve(mediaRowsOnly(db)),
  });
});
afterAll(async () => {
  await routes?.close();
});

const database = () => {
  if (routes === undefined) throw new Error('The database is not ready');
  return routes;
};

/** Signed in as that role's member through the test header, on this file's database. */
const apiAs = (role: 'owner' | 'viewer' | 'photographer') => {
  const origin = TEST_ADDRESSES.DASHBOARD_ORIGIN;
  const fetch = browserFetch(database().app, { origin, extra: { 'X-Test-Staff': role } });
  return createHttpApi({ baseUrl: origin, fetch }).staff;
};
const ownerApi = () => Promise.resolve(apiAs('owner'));

describeStaffAreasContract('http on the API', ownerApi);
describeStaffSettingsContract('http on the API', ownerApi);
describeStaffListingsContract('http on the API', () => {
  const staff = apiAs('owner');
  const write = () => houseIn('Contract house');
  return Promise.resolve({
    staff,
    viewer: apiAs('viewer'),
    photographer: apiAs('photographer'),
    photographerId: PHOTOGRAPHER.id,
    houseWithPhotos: async () => {
      const { id } = await staff.createListing(write(), { idempotencyKey: randomUUID() });
      await database().addPhoto(id);
      await database().addPhoto(id);
      return id;
    },
    write,
    newKey: randomUUID,
  });
});

const t = staffAuthApp('httpcontract');
let totpUri = '';
const email = t.emailOf('member');

beforeAll(async () => {
  await t.addMember('member', 'agent', PASSWORD);
  const { browser } = await t.signIn(email, PASSWORD);
  const setup = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
  ({ totpUri } = (await setup.json()) as { totpUri: string });
  const confirm = await browser.post('/v1/staff/auth/two-factor/confirm', {
    code: nextCode(totpUri),
  });
  expect(confirm.status).toBe(200);
  expect((await staffBrowser(t.app).get('/v1/staff/auth/session')).status).toBe(401);
});

describeStaffAuthContract('http on the API', () =>
  Promise.resolve({
    auth: createHttpApi({ baseUrl: DASHBOARD, fetch: browserFetch(t.app) }).auth,
    member: { email, password: PASSWORD, nextCode: () => nextCode(totpUri) },
  }),
);
