import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { LOCALES, THEMES, setPreferenceCookies } from './helpers';

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    test(`kit in ${locale}, ${theme}: readable and accessible`, async ({ page, context }, info) => {
      await setPreferenceCookies(context, { locale, theme });
      await page.goto('/kit');
      await expect(page.getByRole('heading', { level: 1, name: 'Kit' })).toBeVisible();
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        scan.violations.map(
          ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
      await page.screenshot({
        path: info.outputPath(`kit-${locale}-${theme}.png`),
        fullPage: true,
      });
    });
  }
}

test('Kurdish uses Vazirmatn for its own letters', async ({ page }) => {
  await page.goto('/kit');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  // ڕ ڵ ێ ۆ ە sit in U+0600–06FF, the part of Vazirmatn a Kurdish page must load.
  const arabicFace = await page.evaluate(() =>
    [...document.fonts].some(
      (font) =>
        font.family === 'Vazirmatn' &&
        font.unicodeRange.includes('U+600-6FF') &&
        font.status === 'loaded',
    ),
  );
  expect(arabicFace).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px Vazirmatn', 'ڕ ڵ ێ ۆ ە'))).toBe(true);
});

test('dialog opens, closes with Escape and gives focus back', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/kit');
  const trigger = page.getByRole('button', { name: 'Dialog' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'Published' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('saving shows the loader, then a toast', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/kit');
  const save = page.getByRole('button', { name: 'Save', exact: true }).first();
  await save.click();
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toBeFocused();
  await expect(page.locator('[data-sonner-toast]').getByText('Published')).toBeVisible();
});
