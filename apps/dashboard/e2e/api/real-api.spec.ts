import type { BrowserContext, Page } from '@playwright/test';
import { setPreferenceCookies } from '../helpers';
import { addsAndEditsAHouse, ordersPhotos } from './houses-flow';
import { sendsFilesAndPublishes } from './uploads-flow';
import { acceptInvite, signIn, turnOnTwoFactor } from './owner-flow';
import { MEDIA_ENV, OWNER_EMAIL } from './setup';
import { expect, test } from '../test';

const TREE = 'Governorates, cities and neighbourhoods';

const addGovernorate = async (page: Page) => {
  await page.goto('/areas');
  await page.getByRole('button', { name: 'Add a governorate' }).click();
  const sheet = page.getByRole('dialog', { name: 'New governorate' });
  await sheet.getByLabel('Name in کوردی').fill('پارێزگای تاقیکردنەوە');
  await sheet.getByLabel('Name in English').fill('Test Governorate');
  await sheet.getByRole('button', { name: 'Save the area' }).click();
  await expect(page.getByText('Area saved')).toBeVisible();
};

const expectGovernorate = async (page: Page) => {
  await expect(
    page.getByRole('region', { name: TREE }).getByText('Test Governorate'),
  ).toBeVisible();
};

/** The production cookies: host-only session, and the device cookie kept to the sign-in routes. */
const expectProductionCookies = async (context: BrowserContext) => {
  const cookies = await context.cookies();
  const named = (name: string) => cookies.find((cookie) => cookie.name === name);
  expect(named('__Host-uplink.session_token')).toMatchObject({
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Lax',
  });
  expect(named('__Secure-uplink.known_device')).toMatchObject({
    path: '/v1/staff/auth',
    secure: true,
    httpOnly: true,
    sameSite: 'Strict',
  });
  expect(cookies.filter(({ name }) => /^uplink\.(session|known|two_factor)/.test(name))).toEqual(
    [],
  );
};

/** Next compresses what it serves; a staff answer must stay as it is (BREACH). */
const expectUncompressedAnswers = async (page: Page) => {
  const pageAnswer = await page.request.get('/areas');
  expect(pageAnswer.headers()['content-encoding']).toBe('gzip');
  for (const path of ['/v1/staff/areas', '/v1/staff/auth/session']) {
    const answer = await page.request.get(path);
    expect(answer.status()).toBe(200);
    expect(answer.headers()['content-encoding']).toBeUndefined();
    expect(answer.headers()['cache-control']).toBe('private, no-store, no-transform');
  }
};

/** The account menu shows who is signed in, with no sample role switch, and signs out. */
const signOut = async (page: Page) => {
  await page.getByRole('button', { name: 'Your account' }).click();
  await expect(page.getByRole('menu').getByText(OWNER_EMAIL)).toBeVisible();
  await expect(page.getByText('Act as (sample)')).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
};

test('an invited owner sets a password, turns on two-factor, edits areas and houses, and signs out', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  // Nobody is signed in: the dashboard sends us to sign in.
  await page.goto('/areas');
  await expect(page).toHaveURL(/\/login$/);
  await acceptInvite(page);

  // An owner without two-factor must turn it on first, even when opening another page.
  await signIn(page);
  await expect(page).toHaveURL(/\/login\/two-factor$/);
  await page.goto('/areas');
  await expect(page).toHaveURL(/\/login\/two-factor$/);
  const backupCode = await turnOnTwoFactor(page);

  // Areas are stored by the API: a new governorate is still there after a reload.
  await addGovernorate(page);
  await page.reload();
  await expectGovernorate(page);
  await expectUncompressedAnswers(page);

  await signOut(page);
  await page.goto('/areas');
  await expect(page).toHaveURL(/\/login$/);

  // Signing in again needs the second step; a backup code from the setup does it.
  await signIn(page);
  await expect(page).toHaveURL(/\/login\/code$/);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(backupCode);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expectProductionCookies(context);
  // Signed in, the sign-in page sends us on.
  await page.goto('/login');
  await expect(page).toHaveURL(/\/overview$/);
  await page.goto('/areas');
  await expectGovernorate(page);

  const code = await test.step('adds and edits a house', () => addsAndEditsAHouse(page, context));
  await test.step('sends its files and publishes it', () => sendsFilesAndPublishes(page, code));
  await test.step('orders the photos', () => ordersPhotos(page));
});

test("pages may load media from the API's media host and upload to its storage", async ({
  page,
}) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT' };
  const upload = `${MEDIA_ENV.S3_ENDPOINT}/private/uploads/part-1?signature=sample`;
  const photo = `${MEDIA_ENV.MEDIA_PUBLIC_ORIGIN}/photos/one.svg`;
  await page.route(upload, (route) => route.fulfill({ headers, body: '' }));
  await page.route(photo, (route) =>
    route.fulfill({
      headers,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
    }),
  );
  await page.goto('/login');
  const seen = await page.evaluate(
    async ([to = '', from = '']) => {
      const image = new Image();
      image.src = from;
      await image.decode();
      const panorama = await fetch(from);
      const sent = await fetch(to, { method: 'PUT', body: 'bytes' });
      return { width: image.width, panorama: panorama.status, upload: sent.status };
    },
    [upload, photo],
  );
  expect(seen).toEqual({ width: 4, panorama: 200, upload: 200 });
});

test("pages may load media from the API's media host and upload to its storage", async ({
  page,
}) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT' };
  const upload = `${MEDIA_ENV.S3_ENDPOINT}/private/uploads/part-1?signature=sample`;
  const photo = `${MEDIA_ENV.MEDIA_PUBLIC_ORIGIN}/photos/one.svg`;
  await page.route(upload, (route) => route.fulfill({ headers, body: '' }));
  await page.route(photo, (route) =>
    route.fulfill({
      headers,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
    }),
  );
  await page.goto('/login');
  const seen = await page.evaluate(
    async ([to = '', from = '']) => {
      const image = new Image();
      image.src = from;
      await image.decode();
      const panorama = await fetch(from);
      const sent = await fetch(to, { method: 'PUT', body: 'bytes' });
      return { width: image.width, panorama: panorama.status, upload: sent.status };
    },
    [upload, photo],
  );
  expect(seen).toEqual({ width: 4, panorama: 200, upload: 200 });
});
