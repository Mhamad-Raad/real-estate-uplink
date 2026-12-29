import { createHttpApi } from '@uplink/api-client/http';
import {
  describeStaffAreasContract,
  describeStaffAuthContract,
  describeStaffSettingsContract,
} from '@uplink/api-client/testing';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { browserFetch } from '../support/browser-fetch.ts';
import { TEST_ADDRESSES } from '../support/in-memory-app.ts';
import { routeDatabase } from '../support/route-database.ts';
import { staffAuthApp } from '../support/staff-auth-app.ts';
import { DASHBOARD, nextCode, staffBrowser } from '../support/staff-browser.ts';

// The same suites the sample adapter passes, run by the HTTP adapter against the real API.

vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });

const PASSWORD = 'a contract pass phrase';

let routes: Awaited<ReturnType<typeof routeDatabase>> | undefined;
beforeAll(async () => {
  routes = await routeDatabase('http_adapter_contract');
});
afterAll(async () => {
  await routes?.close();
});

/** Signed in as an owner through the test header; settings and areas of this file's database. */
const ownerApi = () => {
  if (routes === undefined) throw new Error('The database is not ready');
  const origin = TEST_ADDRESSES.DASHBOARD_ORIGIN;
  const fetch = browserFetch(routes.app, { origin, extra: { 'X-Test-Staff': 'owner' } });
  return Promise.resolve(createHttpApi({ baseUrl: origin, fetch }).staff);
};

describeStaffAreasContract('http on the API', ownerApi);
describeStaffSettingsContract('http on the API', ownerApi);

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
