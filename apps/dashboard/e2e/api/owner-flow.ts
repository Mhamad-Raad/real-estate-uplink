import { expect, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MAIL_FILE, OWNER_EMAIL } from './setup';

// The invited owner's way in, shared by the real-API flow and the real-API speed check. The
// labels are the English ones: the context sets the `en` locale cookie first.

export const PASSWORD = 'a long end-to-end pass phrase';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The code an authenticator app shows now for this key (RFC 6238: 30 s, 6 digits, SHA-1). */
export const totpCode = (manualKey: string) => {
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
export const lastLinkToOwner = () => {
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

/** The first step, on the sign-in page that is open. */
export const fillSignIn = async (page: Page) => {
  await page.getByLabel('Email').fill(OWNER_EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Next' }).click();
};

export const signIn = async (page: Page) => {
  await page.goto('/login');
  await fillSignIn(page);
};

export const acceptInvite = async (page: Page) => {
  await page.goto(lastLinkToOwner());
  await page.getByLabel('New password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('New password again').fill(PASSWORD);
  // The token leaves the address as soon as the page has read it.
  await expect(page).toHaveURL(/\/login\/password$/);
  await page.getByRole('button', { name: 'Save the password' }).click();
  await expect(page.getByText('Your password is saved. Sign in with it now.')).toBeVisible();
};

/** Turns on two-factor with the key shown, which opens `next`; returns one of the backup codes. */
export const turnOnTwoFactor = async (page: Page, next = /\/overview$/) => {
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  const manualKey = (await page.locator('code').textContent()) ?? '';
  const backupCode = (await page.getByRole('listitem').first().textContent()) ?? '';
  await page.getByLabel('Six-digit code').fill(totpCode(manualKey));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page).toHaveURL(next);
  return backupCode.trim();
};

/**
 * The whole way in for a fresh database: the invite link, a password, two-factor. Ends on the
 * overview, signed in; returns one of the backup codes.
 */
export const firstSignIn = async (page: Page) => {
  await acceptInvite(page);
  await signIn(page);
  await expect(page).toHaveURL(/\/login\/two-factor$/);
  return turnOnTwoFactor(page);
};
