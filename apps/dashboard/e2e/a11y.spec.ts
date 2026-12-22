import { expect, test } from '@playwright/test';
import { expectAccessible, isPhone, setPreferenceCookies, THEMES } from './helpers';

for (const theme of THEMES) {
  test(`settings and not-found in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });

  test(`open menus and panels in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/houses');
    await page.getByRole('button', { name: 'زمان' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectAccessible(page, { isMenuOpen: true });
    await page.keyboard.press('Escape');
    if (isPhone(page)) {
      await page.getByRole('button', { name: 'کردنەوەی بەشەکان' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press('Escape');
    }
    await page.goto('/kit');
    await page.getByRole('button', { name: 'Dialog', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'هەڵگرتن', exact: true }).first().click();
    await expect(page.locator('[data-sonner-toast]')).toBeVisible();
    await expectAccessible(page);
  });
}
