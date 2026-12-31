import type { BrowserContext, Page } from '@playwright/test';
import {
  expectAccessible,
  isPhone,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const LIST = 'Sections on the app’s home';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/home-sections');
  await expect(page.getByRole('region', { name: LIST })).toBeVisible();
};

const titles = (page: Page) =>
  page.getByRole('region', { name: LIST }).getByRole('listitem').locator('span.text-body-strong');

for (const theme of THEMES) {
  test(`home sections in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/home-sections');
    await expect(page.getByRole('region', { name: 'بەشەکانی سەرەکیی ئەپەکە' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'زیادکردنی بەشێک' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('reorders with the arrows and hides a section', async ({ page }) => {
    await expect(titles(page).first()).toHaveText('Featured');
    await page.getByRole('button', { name: 'Move Featured down' }).click();
    await expect(page.getByText('New order saved')).toBeVisible();
    await expect(titles(page).nth(1)).toHaveText('Featured');
    await page.getByRole('switch', { name: 'Show Latest in the app' }).click();
    await expect(page.getByText('Latest is hidden from the app')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Show Latest in the app' })).not.toBeChecked();
  });

  test('adds a hand-picked section with houses by code', async ({ page }) => {
    await page.getByRole('button', { name: 'Add a section' }).click();
    const sheet = page.getByRole('dialog', { name: 'New section' });
    await sheet.getByRole('button', { name: 'Save the section' }).click();
    await expect(sheet.getByText('Write the title in Kurdish.')).toBeVisible();
    await sheet.getByLabel('Title in کوردی').fill('هەڵبژاردەی ئێمە');
    await sheet.getByLabel('Title in English').fill('Our picks');
    await sheet.getByRole('combobox', { name: 'What it shows' }).click();
    await page.getByRole('option', { name: 'Hand-picked houses' }).click();
    await sheet.getByLabel('House code to add').fill('UPL-9999');
    await sheet.getByRole('button', { name: 'Add the house' }).click();
    await expect(sheet.getByText('No house has this code.')).toBeVisible();
    await sheet.getByLabel('House code to add').fill('upl 2');
    await sheet.getByRole('button', { name: 'Add the house' }).click();
    await expect(sheet.getByRole('button', { name: 'Remove \u2066UPL-0002\u2069' })).toBeVisible();
    await sheet.getByLabel('House code to add').fill('UPL-0002');
    await sheet.getByRole('button', { name: 'Add the house' }).click();
    await expect(sheet.getByText('This house is in the section already.')).toBeVisible();
    await sheet.getByRole('button', { name: 'Save the section' }).click();
    await expect(page.getByText('Section saved')).toBeVisible();
    await expect(titles(page).last()).toHaveText('Our picks');
  });

  test('edits a saved search', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit Houses with a garden' }).click();
    const sheet = page.getByRole('dialog', { name: 'Edit Houses with a garden' });
    await expect(sheet.getByText('This search has more conditions set elsewhere.')).toBeVisible();
    await sheet.getByRole('checkbox', { name: 'House', exact: true }).click();
    await sheet.getByLabel('Highest price, US$').fill('250000');
    await sheet.getByRole('checkbox', { name: 'Only houses with a 360° tour' }).click();
    await sheet.getByRole('button', { name: 'Save the section' }).click();
    await expect(page.getByText('Section saved')).toBeVisible();
    await page.getByRole('button', { name: 'Edit Houses with a garden' }).click();
    await expect(page.getByLabel('Highest price, US$')).toHaveValue('250000');
  });
});

test('home sections: a refused save gives the keyboard back to the field', async ({
  page,
  context,
}) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Edit Latest' }).click();
  const title = page.getByLabel('Title in English');
  await title.fill('Mine');
  await page.evaluate(async () => {
    const staff = window.uplinkSampleStaff;
    const section = (await staff?.listHomeSections())?.find((item) => item.title.en === 'Latest');
    if (!staff || !section) throw new Error('The samples have this section.');
    const { type, layout, title, cityId, itemIds, filter, maxItems, isActive } = section;
    const written = { type, layout, title, cityId, itemIds, filter, maxItems, isActive };
    await staff.saveHomeSection(section.id, { version: section.version, section: written });
  });
  await title.press('Enter');
  await expect(page.getByText('Someone else changed this section first')).toBeVisible();
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('Mine');
});

test('home sections in ckb: a title has room on a phone', async ({ page, context }) => {
  test.skip(!isPhone(page), 'A desktop row has the room.');
  await setPreferenceCookies(context, { locale: 'ckb' });
  await page.goto('/home-sections');
  const rows = page.getByRole('region', { name: 'بەشەکانی سەرەکیی ئەپەکە' }).getByRole('listitem');
  await expect(rows).toHaveCount(4);
  for (const row of await rows.all()) {
    const title = row.locator('span.text-body-strong');
    expect((await title.boundingBox())?.width).toBeGreaterThan(250);
    expect(await title.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
    expect((await row.boundingBox())?.height).toBeLessThan(170);
  }
});

test('home sections: a viewer can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Agent' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Your role can look at the home sections')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a section' })).toHaveCount(0);
  await expect(page.getByRole('switch').first()).toBeDisabled();
});

test('home sections: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/home-sections');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: LIST })).toBeVisible({ timeout: 10_000 });
});
