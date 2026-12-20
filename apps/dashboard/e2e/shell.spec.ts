import { expect, test } from '@playwright/test';
import { isPhone, usePreferences } from './helpers';

test('opens in Kurdish, right to left and dark', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/houses$/);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ckb');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { level: 1, name: 'خانووەکان' })).toBeVisible();
});

test('remembers the language', async ({ page }) => {
  await page.goto('/houses');
  await page.getByRole('button', { name: 'زمان' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1, name: 'Houses' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('remembers the theme', async ({ page, context }) => {
  await usePreferences(context, { locale: 'en' });
  await page.goto('/houses');
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('ignores a cookie it does not know', async ({ page, context }) => {
  await usePreferences(context, { locale: 'fr', theme: 'sepia' });
  await page.goto('/houses');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ckb');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('moves between sections', async ({ page, context }) => {
  await usePreferences(context, { locale: 'en' });
  await page.goto('/houses');
  if (isPhone(page)) {
    await expect(page.getByRole('complementary')).toBeHidden();
    await page.getByRole('button', { name: 'Open sections' }).click();
  }
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.getByRole('link', { name: 'Houses', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await nav.getByRole('link', { name: 'Leads' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('shows a page for a wrong link', async ({ page, context }) => {
  await usePreferences(context, { locale: 'en' });
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to houses' }).click();
  await expect(page).toHaveURL(/\/houses$/);
});
