import type { Page } from '@playwright/test';
import { expectAccessible, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

/** Codes are shown wrapped in direction marks, so they never flip in Kurdish or Arabic. */
const CODE_LINK = /^\u2066UPL-\d{4}\u2069$/;

const table = (page: Page) => page.getByRole('region', { name: 'خانووەکان' });
const bodyRows = (page: Page) => table(page).locator('tbody tr');

const pick = async (page: Page, filter: string, option: string) => {
  await page.getByRole('combobox', { name: filter }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
};

test.beforeEach(async ({ context }) => {
  await setPreferenceCookies(context, { locale: 'ckb' });
});

test('lists every sample house, newest change first', async ({ page }) => {
  await page.goto('/houses');
  await expect(bodyRows(page)).toHaveCount(20);
  await expect(page.getByText('خانووی 1 تا 20')).toBeVisible();
  await expect(page.getByRole('button', { name: 'لاپەڕەی دواتر' })).toBeDisabled();
});

test('filters by deal and keeps the filter in the address', async ({ page }) => {
  await page.goto('/houses');
  await pick(page, 'مامەڵە', 'بۆ کرێ');
  await expect(page).toHaveURL(/deal=rent/);
  const rows = bodyRows(page);
  await expect(rows.first()).toContainText('بۆ کرێ');
  for (const row of await rows.all()) await expect(row).toContainText('بۆ کرێ');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'مامەڵە' })).toContainText('بۆ کرێ');
});

test('neighbourhoods follow the chosen city', async ({ page }) => {
  await page.goto('/houses');
  await expect(page.getByText('سەرەتا شارێک هەڵبژێرە')).toBeVisible();
  await pick(page, 'شار', 'سلێمانی');
  await expect(page).toHaveURL(/city=/);
  await expect(page.getByText('سەرەتا شارێک هەڵبژێرە')).toBeHidden();
  await page.getByRole('combobox', { name: 'گەڕەک' }).click();
  expect(await page.getByRole('option').count()).toBeGreaterThan(1);
});

test('sorts by our price on the server', async ({ page }) => {
  await page.goto('/houses');
  await page.getByRole('button', { name: 'ڕیزکردن بە نرخی لای ئێمە' }).click();
  await expect(page).toHaveURL(/sort=price_asc/);
  const header = page.locator('th', { has: page.getByRole('button', { name: /نرخی لای ئێمە/ }) });
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
});

test('a search with no match says so and clears', async ({ page }) => {
  await page.goto('/houses');
  await page.getByRole('searchbox', { name: 'گەڕان بە کۆد یان ناونیشان' }).fill('zzzz-nothing');
  await expect(page.getByText('هیچ خانوویەک لەگەڵ ئەم پاڵاوتنە ناگونجێت')).toBeVisible();
  await expect(page).toHaveURL(/q=zzzz-nothing/);
  await page.getByRole('button', { name: 'لابردنی پاڵاوتن' }).last().click();
  await expect(page).toHaveURL(/\/houses$/);
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(bodyRows(page)).toHaveCount(20);
});

test('opens the editor from a row, and a tab from the row menu', async ({ page }) => {
  await page.goto('/houses');
  const link = table(page).getByRole('link', { name: CODE_LINK }).first();
  const code = (await link.textContent())?.replace(/[\u2066-\u2069]/g, '') ?? '';
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/houses/${code}$`));
  await page.goBack();
  await page.getByRole('button', { name: new RegExp(`کردارەکانی .${code}.`) }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('menuitem', { name: 'نرخەکان' }).click();
  await expect(page).toHaveURL(new RegExp(`/houses/${code}/prices$`));
});

for (const theme of THEMES) {
  test(`table, filters and row menu in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/houses?deal=sale');
    await expect(bodyRows(page).first()).toBeVisible();
    await expectAccessible(page);
    await page
      .getByRole('button', { name: /^کردارەکانی / })
      .first()
      .click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectAccessible(page, { isMenuOpen: true });
    await page.keyboard.press('Escape');
    await page.goto('/houses?q=zzzz-nothing');
    await expect(page.getByText('هیچ خانوویەک لەگەڵ ئەم پاڵاوتنە ناگونجێت')).toBeVisible();
    await expectAccessible(page);
  });
}

test('the table in English reads left to right', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('region', { name: 'Houses' }).locator('tbody tr')).toHaveCount(20);
  await expectAccessible(page);
});
