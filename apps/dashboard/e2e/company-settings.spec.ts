import type { BrowserContext, Page } from '@playwright/test';
import {
  expectAccessible,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const COMPANY = 'Company settings';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Save the settings' })).toBeVisible();
};

for (const theme of THEMES) {
  test(`company settings in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/settings');
    await expect(page.getByRole('button', { name: 'هەڵگرتنی ڕێکخستنەکان' })).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('checks every field and saves numbers typed in any digits', async ({ page }) => {
    const company = page.getByRole('region', { name: COMPANY });
    await company.getByLabel('Phone number').fill('123');
    await company.getByLabel('Email').fill('hello');
    await company.getByLabel('iPhone').fill('1.2');
    await company.getByLabel('Dinars for one US dollar').fill('5');
    await company.getByRole('button', { name: 'Save the settings' }).click();
    await expect(company.getByText('This number is not complete or not correct.')).toBeVisible();
    await expect(company.getByText('Write a full email address')).toBeVisible();
    await expect(company.getByText('Write three numbers with dots')).toBeVisible();
    await expect(company.getByText('Write a whole number from 100 to 100,000.')).toBeVisible();
    await company.getByLabel('Phone number').fill('٠٧٥٠ ١٢٣ ٤٥٦٧');
    await company.getByLabel('Email').fill('hello.sample@example.com');
    await company.getByLabel('iPhone').fill('1.2.0');
    await company.getByLabel('Dinars for one US dollar').fill('1,480');
    await company.getByRole('button', { name: 'Save the settings' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await expect(company.getByLabel('Phone number')).toHaveValue('+964 750 123 4567');
    await expect(company.getByLabel('Dinars for one US dollar')).toHaveValue('1480');
  });
});

test('company settings: keeps what was typed when someone else saves first', async ({
  page,
  context,
}) => {
  await openInEnglish(page, context);
  const company = page.getByRole('region', { name: COMPANY });
  await page.evaluate(async () => {
    const settings = await window.uplinkSampleStaff?.getSettings();
    if (!settings) throw new Error('The page is not on sample data.');
    const { version, contact, minSupportedVersion, featureFlags, cityIds } = settings;
    const rest = { version, contact, minSupportedVersion, featureFlags, cityIds };
    await window.uplinkSampleStaff?.updateSettings({ ...rest, usdToIqd: 1600 });
  });
  await company.getByLabel('Email').fill('typed.sample@example.com');
  await company.getByRole('button', { name: 'Save the settings' }).click();
  const conflict = company.getByRole('alert').filter({ hasText: 'Someone else saved' });
  await expect(conflict).toBeVisible();
  await expect(company.getByLabel('Email')).toHaveValue('typed.sample@example.com');
  await expectAccessible(page);

  await conflict.getByRole('button', { name: 'Reload' }).press('Enter');
  await expect(conflict).toBeHidden();
  await expect(company.getByLabel('Phone number')).toBeFocused();
  await expect(company.getByLabel('Dinars for one US dollar')).toHaveValue('1600');
  await company.getByLabel('Email').fill('typed.sample@example.com');
  await company.getByRole('button', { name: 'Save the settings' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await expect(company.getByLabel('Dinars for one US dollar')).toHaveValue('1600');
});

test('company settings: warns when the exchange rate is old', async ({ page, context }) => {
  const now = new Date();
  await page.clock.install({ time: now });
  await openInEnglish(page, context);
  const company = page.getByRole('region', { name: COMPANY });
  await expect(company.getByText(/more than 7 days ago/)).toHaveCount(0);
  await page.clock.setSystemTime(new Date(now.getTime() + 8 * 86_400_000));
  // Typing re-renders the form, which reads the clock again.
  await company.getByLabel('Dinars for one US dollar').fill('1,500');
  await expect(company.getByRole('alert').getByText(/more than 7 days ago/)).toBeVisible();
});

test('company settings: an agent can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Agent' }).click();
  await page.keyboard.press('Escape');
  const company = page.getByRole('region', { name: COMPANY });
  await expect(company.getByText('Only the owner and admins can change these.')).toBeVisible();
  await expect(company.getByLabel('Phone number')).toBeDisabled();
  await expect(company.getByRole('button', { name: 'Save the settings' })).toHaveCount(0);
});

test('company settings: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/settings');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Save the settings' })).toBeVisible({
    timeout: 10_000,
  });
});
