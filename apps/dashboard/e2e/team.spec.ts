import type { BrowserContext, Page } from '@playwright/test';
import {
  expectAccessible,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const TABLE = 'Team members';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/team');
  await expect(page.getByRole('region', { name: TABLE })).toBeVisible();
};

for (const theme of THEMES) {
  test(`team in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/team');
    await expect(page.getByRole('region', { name: 'ئەندامانی تیم' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'بانگهێشتکردنی کەسێک' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('changes a role, turns a member off, and keeps an owner', async ({ page }) => {
    await page.getByRole('combobox', { name: 'Role of Karwan Sample' }).click();
    await page.getByRole('option', { name: 'Admin' }).click();
    await expect(page.getByText('Team member updated')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Role of Karwan Sample' })).toHaveText('Admin');
    await expect(page.getByText('Owners and admins must set up two-step sign-in')).toBeVisible();
    const access = page.getByRole('switch', { name: 'Shilan Sample can sign in' });
    await access.click();
    await expect(access).not.toBeChecked();
    await page.getByRole('combobox', { name: 'Role of Aram Sample' }).click();
    await page.getByRole('option', { name: 'Admin' }).click();
    await expect(page.getByText('The team needs at least one active owner.')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Role of Aram Sample' })).toHaveText('Owner');
  });

  test('invites someone, checking the email first', async ({ page }) => {
    await page.getByRole('button', { name: 'Invite someone' }).click();
    const sheet = page.getByRole('dialog', { name: 'Invite a team member' });
    await sheet.getByRole('button', { name: 'Send the invite' }).click();
    await expect(sheet.getByText('Write their name.')).toBeVisible();
    await sheet.getByLabel('Name').fill('Dana Sample');
    await sheet.getByLabel('Email').fill('dana');
    await sheet.getByRole('button', { name: 'Send the invite' }).click();
    await expect(sheet.getByText('Write a full email address')).toBeVisible();
    await sheet.getByLabel('Email').fill('Lana.Sample@example.com');
    await sheet.getByRole('button', { name: 'Send the invite' }).click();
    await expect(sheet.getByText('Someone on the team already has this email.')).toBeVisible();
    await sheet.getByLabel('Email').fill('dana.sample@example.com');
    await sheet.getByRole('combobox', { name: 'Role' }).click();
    await page.getByRole('option', { name: 'Photographer' }).click();
    await sheet.getByRole('button', { name: 'Send the invite' }).click();
    await expect(page.getByText('Invite sent to dana.sample@example.com')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Role of Dana Sample' })).toHaveText(
      'Photographer',
    );
  });
});

test('team: an admin can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Admin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Only the owner can change the team.')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('team: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/team');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: TABLE })).toBeVisible({ timeout: 10_000 });
});
