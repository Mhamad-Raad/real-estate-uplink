import { expect, test } from '@playwright/test';
import { isPhone, setPreferenceCookies } from './helpers';

test('opens in Kurdish, right to left and dark', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/overview$/);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ckb');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { level: 1, name: 'پوختە' })).toBeVisible();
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
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  await page.getByRole('button', { name: 'Your account' }).click();
  // The page switches at once; wait for the save itself before reloading.
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST'),
    page.getByRole('menuitemradio', { name: 'Light' }).click(),
  ]);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('ignores a cookie it does not know', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'fr', theme: 'sepia' });
  await page.goto('/houses');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ckb');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('moves between sections', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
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
  await setPreferenceCookies(context, { locale: 'en' });
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to houses' }).click();
  await expect(page).toHaveURL(/\/houses$/);
});

test('a failed save keeps the page and the old theme', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  // Server functions are POST requests to the page; fail them as if the network dropped.
  await page.route('**/houses', async (route) => {
    await (route.request().method() === 'POST' ? route.abort() : route.continue());
  });
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('[data-sonner-toast]').getByText('That did not work')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { level: 1, name: 'Houses' })).toBeVisible();
});

test('sends the security headers', async ({ request }) => {
  const headers = (await request.get('/houses')).headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-robots-tag']).toBe('noindex, nofollow');
});

test('settings apply a language only when it is pressed', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/settings');
  const saves: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') saves.push(request.url());
  });
  await page.getByRole('button', { name: 'English', exact: true }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(saves).toEqual([]);
  await page.getByRole('button', { name: 'عربي', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: 'عربي', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('a failed language save keeps the language', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/settings');
  await page.route('**/settings', async (route) => {
    await (route.request().method() === 'POST' ? route.abort() : route.continue());
  });
  await page.getByRole('button', { name: 'کوردی', exact: true }).click();
  await expect(page.locator('[data-sonner-toast]').getByText('That did not work')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the skip link moves focus to the content', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  expect((await skip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('Back after the skip link and another page shows the page it came from', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/overview');
  const open = async (name: string) => {
    if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
    const nav = page.getByRole('navigation', { name: 'Sections' });
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  };
  await open('Areas');
  const entries = await page.evaluate(() => window.history.length);
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await open('Team');
  await page.goBack();
  await expect(page).toHaveURL(/\/areas$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Areas', exact: true })).toBeVisible();
  // One more Back leaves the page: the skip link added no entry of its own.
  await page.goBack();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  expect(entries).toBe(await page.evaluate(() => window.history.length - 1));
});

test('the skip link works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    ...(baseURL !== undefined && { baseURL }),
  });
  const page = await context.newPage();
  await page.goto('/areas');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/areas#main$/);
  await context.close();
});

test('a second choice while a save runs is ignored, so page and cookie agree', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en', theme: 'dark' });
  await page.goto('/settings');
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
  await page.route('**/settings', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await page.getByRole('button', { name: 'عربي', exact: true }).click();
  const light = page.getByRole('button', { name: 'Light', exact: true });
  await expect(light).toHaveAttribute('aria-disabled', 'true');
  await light.click({ force: true });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  release(undefined);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const theme = (await context.cookies()).find((cookie) => cookie.name === 'theme');
  expect(theme?.value).toBe('dark');
});
