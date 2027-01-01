import type { Page } from '@playwright/test';
import { messages } from '@uplink/i18n/messages';
import { writeOf } from '../src/features/houses/editor/form/listing-write';
import {
  answerLeaveQuestion,
  expectAccessible,
  moveInHistory,
  setPreferenceCookies,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const CODE = 'UPL-0001';
/** Codes are shown wrapped in direction marks, so they never flip in Kurdish or Arabic. */
const SHOWN_CODE = `\u2066${CODE}\u2069`;

/** Each tab and what shows once its house has loaded (the skeleton is gone). */
const LOADED = [
  ['', 'About the house'],
  ['/prices', 'Price and payment'],
  ['/location', 'Where the house is'],
  ['/photos', 'Photos'],
  ['/tour', '360° tour'],
  ['/translations', 'Kurdish'],
  ['/history', 'House history'],
] as const;

const saveButton = (page: Page) => page.getByRole('button', { name: 'Save changes' });

test.beforeEach(async ({ context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
});

for (const theme of THEMES) {
  for (const [tab, heading] of LOADED) {
    test(`the ${tab || '/details'} tab is accessible once loaded, ${theme}`, async ({
      page,
      context,
    }) => {
      await setPreferenceCookies(context, { locale: 'en', theme });
      await page.goto(`/houses/${CODE}${tab}`);
      await expect(page.getByRole('heading', { level: 2, name: heading }).first()).toBeVisible();
      await expectAccessible(page);
    });
  }
}

test('the editor reads right to left in Arabic and passes the scan', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'ar' });
  await page.goto(`/houses/${CODE}/translations`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const english = page.getByRole('region', { name: 'الإنجليزية' }).getByRole('textbox').first();
  await expect(english).toHaveAttribute('dir', 'ltr');
  await expectAccessible(page);
});

for (const locale of ['ckb', 'ar', 'en'] as const) {
  test(`a photographer is given the house and it is kept, ${locale}`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale });
    const words = messages[locale].dashboardHouses.photographer;
    await page.goto(`/houses/${CODE}`);
    const choice = page.getByRole('combobox', { name: words.label, exact: true });
    await expect(choice).toHaveText(words.nobody);
    await choice.click();
    await expectAccessible(page, { isMenuOpen: true });
    await page.getByRole('option', { name: 'Rebin' }).click();
    await expect(page.getByText(words.saved)).toBeVisible();
    await expect(choice).toHaveText(/Rebin/);
    await expectAccessible(page);
  });
}

test('a price above the official price is refused on its field', async ({ page }) => {
  await page.goto(`/houses/${CODE}/prices`);
  const ours = page.getByRole('textbox', { name: 'Price through us' });
  await ours.fill('999999999');
  await saveButton(page).click();
  await expect(page.getByText('Our price cannot be above the official price.')).toBeVisible();
  await expect(ours).toHaveAttribute('aria-invalid', 'true');
  await expectAccessible(page);

  await ours.fill('1000');
  await saveButton(page).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await expect(ours).toHaveValue('1000');
});

test('a status change asks first, then lists what blocks publishing', async ({ page }) => {
  await page.goto('/houses/UPL-0010');
  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('menuitem', { name: 'Make it In review' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Change the status to In review?');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByText('Not ready to publish yet:')).toBeVisible();
  await expect(page.getByText('Add the owner agreement')).toBeVisible();
});

test('photos move with the keyboard and the order saves', async ({ page }) => {
  await page.goto(`/houses/${CODE}/photos`);
  const second = page.getByRole('button', { name: 'Move photo 2' });
  const secondPhoto = await page
    .getByRole('img', { name: `Photo 2 of ${SHOWN_CODE}` })
    .getAttribute('src');
  // Each step waits for what a screen reader hears, so a key never lands before the last one is done.
  const heard = (words: string) =>
    expect(page.getByText(words, { exact: true })).toBeAttached({ timeout: 1000 });
  await second.focus();
  await page.keyboard.press('Space');
  // Picking up is heard first, then at once where the photo is over: its own place.
  await heard('The photo moved to place 2.');
  // The library measures the places a moment after the pick-up; an arrow before that is ignored, and
  // another press from place 1 has nowhere further to go.
  await expect(async () => {
    await page.keyboard.press('ArrowLeft');
    await heard('The photo moved to place 1.');
  }).toPass();
  await page.keyboard.press('Space');
  await heard('The photo was dropped at place 1.');
  await expect(page.getByRole('img', { name: `Photo 1 of ${SHOWN_CODE}` })).toHaveAttribute(
    'src',
    secondPhoto ?? '',
  );
  await page.getByRole('button', { name: 'Save order' }).click();
  await expect(page.getByText('Photo order saved')).toBeVisible();
});

test('the location takes typed positions and the privacy choice', async ({ page }) => {
  await page.goto(`/houses/${CODE}/location`);
  const map = page.getByRole('region', { name: 'Map of the house location' });
  await expect(map.locator('canvas')).toBeVisible();
  await expect(
    page.getByText('The map did not load. You can still type the position.'),
  ).toBeHidden();
  await page.getByRole('textbox', { name: 'Latitude' }).fill('35.5601');
  const approximate = page.getByRole('button', { name: 'Approximate area' });
  await approximate.click();
  await expect(approximate).toHaveAttribute('aria-pressed', 'true');
  await saveButton(page).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'House sections' })
    .getByRole('link', { name: 'History' })
    .click();
  await expect(page.getByRole('heading', { level: 2, name: 'House history' })).toBeVisible();
});

test('an unknown code says so', async ({ page }) => {
  await page.goto('/houses/UPL-9999');
  await expect(page.getByText('We could not find this house')).toBeVisible();
  await expectAccessible(page);
});

const tabLink = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'House sections' }).getByRole('link', { name });

/** Someone else saves the house's Kurdish title while this page is open. */
const saveTitleElsewhere = async (page: Page, title: string) => {
  const house = await page.evaluate(
    async (code) => (await window.uplinkSampleStaff?.listListings({ code }, {}))?.items[0],
    CODE,
  );
  if (!house) throw new Error(`The samples have no ${CODE}.`);
  const request = {
    version: house.version,
    listing: { ...writeOf(house), title: { ...house.title, ckb: title } },
  };
  await page.evaluate(({ id, body }) => window.uplinkSampleStaff?.saveListing(id, body), {
    id: house.id,
    body: request,
  });
};

test('asks before another tab or Back drops unsaved edits', async ({ page }) => {
  await page.goto(`/houses/${CODE}`);
  await expect(page.getByRole('heading', { level: 2, name: 'About the house' })).toBeVisible();
  // Nothing typed, nothing asked.
  await tabLink(page, 'Prices').click();
  const ours = page.getByRole('textbox', { name: 'Price through us' });
  await ours.fill('1000');

  await answerLeaveQuestion(page, 'stay', () => tabLink(page, 'Translations').click());
  await expect(page).toHaveURL(new RegExp(`/houses/${CODE}/prices$`));
  await expect(ours).toHaveValue('1000');

  await answerLeaveQuestion(page, 'stay', () => moveInHistory(page, -1));
  await expect(page).toHaveURL(new RegExp(`/houses/${CODE}/prices$`));
  await expect(ours).toHaveValue('1000');

  await answerLeaveQuestion(page, 'leave', () => moveInHistory(page, -1));
  await expect(page).toHaveURL(new RegExp(`/houses/${CODE}$`));
  await expect(page.getByRole('heading', { level: 2, name: 'About the house' })).toBeVisible();
});

for (const browser of ['with the Navigation API', 'without it, as in older browsers'] as const) {
  test(`"stay" after Forward or a jump back keeps the page in step, ${browser}`, async ({
    page,
  }) => {
    if (browser !== 'with the Navigation API') {
      await page.addInitScript(() => {
        Reflect.deleteProperty(window, 'navigation');
      });
    }
    const at = (tab: string) => expect(page).toHaveURL(new RegExp(`/houses/${CODE}${tab}$`));
    await page.goto(`/houses/${CODE}`);
    const hasApi = await page.evaluate(() => 'navigation' in window);
    expect(hasApi).toBe(browser === 'with the Navigation API');
    await tabLink(page, 'Prices').click();
    const ours = page.getByRole('textbox', { name: 'Price through us' });
    await expect(ours).toBeVisible();
    await tabLink(page, 'Translations').click();
    await expect(page.getByRole('region', { name: 'Kurdish' })).toBeVisible();

    await moveInHistory(page, -1);
    await at('/prices');
    await ours.fill('1000');
    await answerLeaveQuestion(page, 'stay', () => moveInHistory(page, 1));
    await at('/prices');
    await expect(ours).toHaveValue('1000');
    // The address and the page agree, so a link to the refused page still asks.
    await answerLeaveQuestion(page, 'leave', () => tabLink(page, 'Translations').click());
    await at('/translations');

    const title = page.getByRole('region', { name: 'Kurdish' }).getByLabel('Title');
    await title.fill('ناوی من');
    await answerLeaveQuestion(page, 'stay', () => moveInHistory(page, -2));
    await at('/translations');
    await expect(title).toHaveValue('ناوی من');
    await answerLeaveQuestion(page, 'leave', () => moveInHistory(page, -2));
    await at('');
    await expect(page.getByRole('heading', { level: 2, name: 'About the house' })).toBeVisible();
  });
}

test('says when someone else saved first, and Reload recovers', async ({ page }) => {
  await page.goto(`/houses/${CODE}/translations`);
  const title = page.getByRole('region', { name: 'Kurdish' }).getByLabel('Title');
  await expect(title).toBeVisible();
  await saveTitleElsewhere(page, 'ناوی کەسێکی تر');
  await title.fill('ناوی من');
  await saveButton(page).click();
  const conflict = page.getByRole('alert').filter({ hasText: 'Someone else saved this house' });
  await expect(conflict).toBeVisible();
  await expect(title).toHaveValue('ناوی من');
  await expectAccessible(page);

  await conflict.getByRole('button', { name: 'Reload' }).press('Enter');
  await expect(conflict).toBeHidden();
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('ناوی کەسێکی تر');
  await title.fill('ناوی من');
  await saveButton(page).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await expect(title).toHaveValue('ناوی من');
});
