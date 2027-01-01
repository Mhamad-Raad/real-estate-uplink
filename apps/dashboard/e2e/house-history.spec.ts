import type { Page } from '@playwright/test';
import { messages } from '@uplink/i18n/messages';
import {
  expectAccessible,
  LOCALES,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
} from './helpers';
import { expect, test } from './test';

const CODE = 'UPL-0001';

/** The card alone: the page itself is a section too, and comes first. */
const historyCard = (page: Page, heading: string) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: heading }) })
    .last();

const openTab = (page: Page, sections: string, tab: string) =>
  page
    .getByRole('navigation', { name: sections })
    .getByRole('link', { name: tab, exact: true })
    .click();

for (const locale of LOCALES) {
  test(`the History tab tells an edit just saved, ${locale}`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale });
    const words = messages[locale].dashboardHouses;
    await page.goto(`/houses/${CODE}/translations`);
    await page.getByRole('textbox').first().fill('ناونیشانی نوێ');
    await page.getByRole('button', { name: words.save.button }).click();
    await expect(page.getByText(words.save.saved)).toBeVisible();
    await openTab(page, words.sections, words.tabs.history);
    const entries = historyCard(page, words.history.heading).getByRole('listitem');
    await expect(entries.first()).toContainText(words.history.actions.update);
    await expect(entries.first()).toContainText(
      words.history.changed.replace('{{parts}}', words.translations.title),
    );
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'en' ? 'ltr' : 'rtl');
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(width).toBe(0);
    await expectAccessible(page);
  });
}

test('the History tab shows that it loads, and that it could not be read until it can', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500 });
  await page.goto(`/houses/${CODE}`);
  await expect(page.getByRole('heading', { name: 'About the house' })).toBeVisible();
  await openTab(page, 'House sections', 'History');
  await expect(page.locator('main [aria-busy]').first()).toBeVisible();
  await setSampleFailure(page, 'FORBIDDEN');
  await expect(page.getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  await expectAccessible(page);
  await setSampleFailure(page);
  await page.getByRole('button', { name: 'Try again' }).last().click();
  await expect(page.getByRole('heading', { name: 'House history' })).toBeVisible();
});
