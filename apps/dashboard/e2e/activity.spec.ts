import type { BrowserContext, Page } from '@playwright/test';
import {
  expectAccessible,
  isPhone,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const LOG = 'Everything the team changed';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/activity');
  await expect(page.getByRole('region', { name: LOG })).toBeVisible();
};

const pick = async (page: Page, label: string, option: string) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
};

for (const theme of THEMES) {
  test(`activity in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/activity');
    await expect(
      page.getByRole('region', { name: 'هەموو ئەو گۆڕانکارییانەی تیمەکە کردوویەتی' }),
    ).toBeVisible();
    await expectAccessible(page);
  });
}

test('activity: shows changes in words and filters by record and person', async ({
  page,
  context,
}) => {
  await openInEnglish(page, context);
  const log = page.getByRole('region', { name: LOG });
  await expect(log.getByText(/changed the price of the house/).first()).toBeVisible();
  await expect(log.getByText(/^Price through us: from /).first()).toBeVisible();
  await expect(log.getByText(/^Price through us: from .*\$.* to .*\$/).first()).toBeVisible();
  await pick(page, 'Record', 'Settings');
  await expect(log.getByText(/the settings/).first()).toBeVisible();
  await expect(log.getByText(/the house/)).toHaveCount(0);
  await expect(log.getByText(/^Dinars for one US dollar: from /).first()).toBeVisible();
  await pick(page, 'Who', 'Naz Sample');
  await expect(page.getByText('Nothing matches')).toBeVisible();
  await pick(page, 'Record', 'Every record');
  await pick(page, 'Who', 'Everyone');
  await expect(log.getByRole('listitem').first()).toBeVisible();
});

test('activity: a change made here shows up at the top', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/team');
  await page.getByRole('switch', { name: 'Shilan Sample can sign in' }).click();
  await expect(page.getByText('Team member updated')).toBeVisible();
  // Moving inside the app keeps the sample data; a reload would start it over.
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  await page.getByRole('link', { name: 'Activity' }).first().click();
  const first = page.getByRole('region', { name: LOG }).getByRole('listitem').first();
  await expect(first).toContainText('changed the team member');
  await expect(first).toContainText('Can sign in: from \u2068yes\u2069 to \u2068no\u2069');
});

test('activity: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/activity');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: LOG })).toBeVisible({ timeout: 10_000 });
});
