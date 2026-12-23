import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import {
  expectAccessible,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';

const TREE = 'Governorates, cities and neighbourhoods';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/areas');
  await expect(page.getByRole('region', { name: TREE })).toBeVisible();
};

for (const theme of THEMES) {
  test(`areas in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/areas');
    await expect(page.getByRole('region', { name: 'پارێزگا، شار و گەڕەکەکان' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'زیادکردنی پارێزگایەک' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('opens a city and finds an area by another spelling', async ({ page }) => {
    const tree = page.getByRole('region', { name: TREE });
    await expect(tree.getByText('Sarchnar')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show the areas in Slemani' }).click();
    await expect(tree.getByText('Sarchnar')).toBeVisible();
    await page.getByLabel('Find an area').fill('ainkawa');
    await expect(tree.getByText('Ankawa')).toBeVisible();
    await expect(tree.getByText('Sarchnar')).toHaveCount(0);
    await page.getByLabel('Find an area').fill('no such place');
    await expect(page.getByText('No area matches this search.')).toBeVisible();
  });

  test('adds a neighbourhood with other spellings, then renames it', async ({ page }) => {
    await page.getByRole('button', { name: 'Add a neighbourhood in Slemani' }).click();
    const sheet = page.getByRole('dialog', { name: 'New neighbourhood' });
    await sheet.getByRole('button', { name: 'Save the area' }).click();
    await expect(sheet.getByText('Write the name in Kurdish.')).toBeVisible();
    await sheet.getByLabel('Name in کوردی').fill('شەقامی سالم');
    await sheet.getByLabel('Name in English').fill('Salim Street');
    await sheet.getByLabel('Other spellings').fill('Salim St\nSalim St\nSalim');
    await sheet.getByRole('button', { name: 'Save the area' }).click();
    await expect(page.getByText('Area saved')).toBeVisible();
    await page.getByRole('button', { name: 'Show the areas in Slemani' }).click();
    const tree = page.getByRole('region', { name: TREE });
    await expect(tree.getByText('Salim Street')).toBeVisible();
    await expect(tree.getByText('Neighbourhood · 2 other spellings')).toBeVisible();
    await page.getByRole('button', { name: 'Edit Salim Street' }).click();
    await page.getByLabel('Name in English').fill('Salim St.');
    await page.getByRole('button', { name: 'Save the area' }).click();
    await expect(tree.getByText('Salim St.', { exact: true })).toBeVisible();
  });
});

test('areas: an agent can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Agent' }).click();
  await page.keyboard.press('Escape');
  await expect(
    page.getByText('Your role can look at the areas but not change them.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Edit / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a governorate' })).toHaveCount(0);
});

test('areas: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/areas');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: TREE })).toBeVisible({ timeout: 10_000 });
});
