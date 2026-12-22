import { expect, test } from '@playwright/test';
import { expectAccessible, isPhone, setPreferenceCookies, THEMES } from './helpers';

const CODE = 'UPL-0001';
/** Codes are shown wrapped in direction marks, so they never flip in Kurdish or Arabic. */
const SHOWN_CODE = `\u2066${CODE}\u2069`;
const EDITOR_TABS = ['prices', 'location', 'photos', 'tour', 'translations', 'history'];

const SECTIONS = [
  '/overview',
  '/houses',
  '/tours',
  '/submissions',
  '/leads',
  '/home-sections',
  '/areas',
  '/team',
  '/activity',
  '/settings',
];

const PAGES = [
  '/login',
  '/login/code',
  ...SECTIONS,
  `/houses/${CODE}`,
  ...EDITOR_TABS.map((tab) => `/houses/${CODE}/${tab}`),
  `/tours/${CODE}`,
];

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} in ckb, ${theme}: opens and is accessible`, async ({ page, context }) => {
      await setPreferenceCookies(context, { locale: 'ckb', theme });
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
    });
  }
}

test('every section is in the sidebar', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/overview');
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  const nav = page.getByRole('navigation', { name: 'Sections' });
  for (const path of SECTIONS) {
    await expect(nav.locator(`a[href="${path}"]`)).toBeVisible();
  }
});

test('moves from the houses to the editor tabs and on to the tour editor', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  await page.getByRole('link', { name: `Edit ${SHOWN_CODE}` }).click();
  await expect(page).toHaveURL(new RegExp(`/houses/${CODE}$`));
  await expect(page.getByRole('heading', { level: 1, name: `House ${SHOWN_CODE}` })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'House sections' });
  await expect(tabs.getByRole('link', { name: 'Details' })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('link', { name: '360° tour' }).click();
  await expect(page).toHaveURL(new RegExp(`/houses/${CODE}/tour$`));
  await expect(tabs.getByRole('link', { name: '360° tour' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.getByRole('link', { name: `Edit the tour of ${SHOWN_CODE}` }).click();
  await expect(page).toHaveURL(new RegExp(`/tours/${CODE}$`));
  await expect(
    page.getByRole('heading', { level: 1, name: `Tour of ${SHOWN_CODE}` }),
  ).toBeVisible();
});

test('the sign-in steps lead into the dashboard', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Enter your code' })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});
