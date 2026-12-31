import { isolateLtr } from '@uplink/i18n';
import { expectAccessible, isPhone, LOCALES, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

test('the dashboard opens on the Overview', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/');
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

test('numbers, the chart and the latest activity', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/overview');
  const numbers = page.getByRole('list', { name: 'Numbers' });
  await expect(numbers.getByRole('link', { name: /Published houses/ })).toBeVisible();
  const chart = page.getByRole('group', { name: 'Leads' });
  await expect(chart.getByRole('img')).toHaveCount(14);
  // One tab stop for the whole chart; arrows move between days and show the tooltip.
  await chart.getByRole('img').last().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('chart-tooltip')).toBeVisible();
  await page.getByRole('button', { name: 'Views' }).click();
  await page.getByRole('button', { name: 'As a table' }).click();
  await expect(page.getByRole('region', { name: 'Views' }).getByRole('row')).toHaveCount(15);
  await expect(page.getByRole('heading', { name: 'Latest activity' })).toBeVisible();
  await page.getByRole('link', { name: 'All activity' }).click();
  await expect(page).toHaveURL(/\/activity$/);
});

test('published houses opens the list of published houses', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/overview');
  await page.getByRole('link', { name: /Published houses/ }).click();
  await expect(page).toHaveURL(/\/houses\?status=published$/);
  await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText('Published');
});

test('the houses in the latest activity are easy to tap on a phone', async ({ page, context }) => {
  test.skip(!isPhone(page), 'A mouse can hit a smaller target.');
  await setPreferenceCookies(context, { locale: 'ckb' });
  await page.goto('/overview');
  const links = page.locator('main li a[href^="/houses/"]');
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
});

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    test(`overview in ${locale}, ${theme}: accessible, with the tooltip open`, async ({
      page,
      context,
    }) => {
      await setPreferenceCookies(context, { locale, theme });
      await page.goto('/overview');
      const columns = page.getByRole('group').getByRole('img');
      await expect(columns).toHaveCount(14);
      await columns.last().hover();
      await expect(page.getByTestId('chart-tooltip')).toBeVisible();
      await expectAccessible(page);
    });
  }
}

test('counts what was just changed on another page', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/submissions');
  await page.getByRole('button', { name: `Open ${isolateLtr('SUB-0001')}` }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'We called the owner' }).click();
  await expect(page.getByText('Submission updated')).toBeVisible();
  await page.keyboard.press('Escape');
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  const numbers = page.getByRole('list', { name: 'Numbers' });
  await expect(numbers.getByRole('link', { name: /New submissions/ })).toContainText('1');
});
