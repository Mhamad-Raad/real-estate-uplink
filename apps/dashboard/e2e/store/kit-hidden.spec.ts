import { expect, test } from '@playwright/test';
import { setPreferenceCookies } from '../helpers';

test.beforeEach(async ({ context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
});

test('a build without the kit switch answers /kit with a 404', async ({ page }) => {
  const response = await page.goto('/kit');
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'This page does not exist' }),
  ).toBeVisible();
});

test('a build without the kit switch has no kit link', async ({ page }) => {
  await page.goto('/houses');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.getByRole('link', { name: 'Houses', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Kit' })).toHaveCount(0);
});
