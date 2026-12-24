import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setPreferenceCookies } from '../helpers';
import { MAIL_FILE, OWNER_EMAIL } from './setup';

const PASSWORD = 'a long end-to-end pass phrase';
const TREE = 'Governorates, cities and neighbourhoods';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The code an authenticator app shows now for this key (RFC 6238: 30 s, 6 digits, SHA-1). */
const totpCode = (manualKey: string) => {
  const bits = manualKey
    .replace(/[\s=]/g, '')
    .toUpperCase()
    .replace(/./g, (letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0'));
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};

/** The path and hash of the newest link emailed to the owner. */
const lastLinkToOwner = () => {
  const mails = readFileSync(MAIL_FILE, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { to: string; text: string });
  const text = mails.filter(({ to }) => to === OWNER_EMAIL).at(-1)?.text ?? '';
  const link = /https?:\/\/\S+#token=[\w-]+/.exec(text)?.[0];
  if (link === undefined) throw new Error('No link emailed to the owner');
  const url = new URL(link);
  return `${url.pathname}${url.hash}`;
};

const signIn = async (page: Page) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(OWNER_EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Next' }).click();
};

const acceptInvite = async (page: Page) => {
  await page.goto(lastLinkToOwner());
  await page.getByLabel('New password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('New password again').fill(PASSWORD);
  // The token leaves the address as soon as the page has read it.
  await expect(page).toHaveURL(/\/login\/password$/);
  await page.getByRole('button', { name: 'Save the password' }).click();
  await expect(page.getByText('Your password is saved. Sign in with it now.')).toBeVisible();
};

/** Turns on two-factor with the key shown; returns one of the backup codes. */
const turnOnTwoFactor = async (page: Page) => {
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  const manualKey = (await page.locator('code').textContent()) ?? '';
  const backupCode = (await page.getByRole('listitem').first().textContent()) ?? '';
  await page.getByLabel('Six-digit code').fill(totpCode(manualKey));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page).toHaveURL(/\/overview$/);
  return backupCode.trim();
};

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

/** The account menu shows who is signed in, with no sample role switch, and signs out. */
const signOut = async (page: Page) => {
  await page.getByRole('button', { name: 'Your account' }).click();
  await expect(page.getByRole('menu').getByText(OWNER_EMAIL)).toBeVisible();
  await expect(page.getByText('Act as (sample)')).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
};

test('an invited owner sets a password, turns on two-factor, edits areas and signs out', async ({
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
});
