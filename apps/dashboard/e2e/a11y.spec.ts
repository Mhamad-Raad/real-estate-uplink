import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { isPhone, setPreferenceCookies, THEMES } from './helpers';

const expectAccessible = async (page: Page, { isMenuOpen = false } = {}) => {
  // Contrast is only fair once fade-ins and slides have finished (loaders loop forever, so skip those).
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== 'running' ||
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']);
  // An open menu hides the page behind it from screen readers and keeps focus inside itself, so the
  // hidden links there cannot take focus; axe cannot see the trap and flags them anyway. Dialogs and
  // sheets keep the rule, so a lost focus trap there still fails.
  const scan = await (isMenuOpen ? builder.disableRules(['aria-hidden-focus']) : builder).analyze();
  expect(
    scan.violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
    ),
  ).toEqual([]);
};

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
