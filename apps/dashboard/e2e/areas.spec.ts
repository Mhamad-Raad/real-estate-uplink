import type { BrowserContext, Page } from '@playwright/test';
import { expectAccessible, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

const TREE = 'Governorates, cities and neighbourhoods';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/areas');
  await expect(page.getByRole('region', { name: TREE })).toBeVisible();
};

for (const theme of THEMES) {
  test(`areas in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/areas');
    await expect(page.getByRole('region', { name: 'پارێزگا، شار و گەڕەکەکان' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'زیادکردنی پارێزگایەک' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('opens a city and finds an area by another spelling', async ({ page }) => {
    const tree = page.getByRole('region', { name: TREE });
    await expect(tree.getByText('Sarchnar')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show the areas in Slemani' }).click();
    await expect(tree.getByText('Sarchnar')).toBeVisible();
    await page.getByLabel('Find an area').fill('ainkawa');
    await expect(tree.getByText('Ankawa')).toBeVisible();
    await expect(tree.getByText('Sarchnar')).toHaveCount(0);
    await page.getByLabel('Find an area').fill('no such place');
    await expect(page.getByText('No area matches this search.')).toBeVisible();
  });

  test('adds a neighbourhood with other spellings, then renames it', async ({ page }) => {
    await page.getByRole('button', { name: 'Add a neighbourhood in Slemani' }).click();
    const sheet = page.getByRole('dialog', { name: 'New neighbourhood' });
    await sheet.getByRole('button', { name: 'Save the area' }).click();
    await expect(sheet.getByText('Write the name in Kurdish.')).toBeVisible();
    await sheet.getByLabel('Name in کوردی').fill('شەقامی سالم');
    await sheet.getByLabel('Name in English').fill('Salim Street');
    await sheet.getByLabel('Other spellings').fill('Salim St\nSalim St\nSalim');
    await sheet.getByRole('button', { name: 'Save the area' }).click();
    await expect(page.getByText('Area saved')).toBeVisible();
    await page.getByRole('button', { name: 'Show the areas in Slemani' }).click();
    const tree = page.getByRole('region', { name: TREE });
    await expect(tree.getByText('Salim Street')).toBeVisible();
    await expect(tree.getByText('Neighbourhood · 2 other spellings')).toBeVisible();
    await page.getByRole('button', { name: 'Edit Salim Street' }).click();
    await page.getByLabel('Name in English').fill('Salim St.');
    await page.getByRole('button', { name: 'Save the area' }).click();
    await expect(tree.getByText('Salim St.', { exact: true })).toBeVisible();
  });
});

test('areas: archives an area, marks it, and brings it back', async ({ page, context }) => {
  await openInEnglish(page, context);
  const tree = page.getByRole('region', { name: TREE });
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Archive Slemani', exact: true }).click();
  await dialog.getByRole('button', { name: 'Archive' }).click();
  await expect(dialog.getByText('Archive the areas inside it first.')).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Show the areas in Slemani' }).click();
  await page.getByRole('button', { name: 'Archive Sarchnar' }).click();
  await dialog.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Area archived')).toBeVisible();
  await expect(tree.getByText('Archived', { exact: true })).toBeVisible();
  // The same button, now the other way round, keeps the keyboard's place.
  const bringBack = page.getByRole('button', { name: 'Bring back Sarchnar' });
  await expect(bringBack).toBeFocused();
  await expectAccessible(page);

  await bringBack.click();
  await dialog.getByRole('button', { name: 'Bring back' }).click();
  await expect(page.getByText('Area is back')).toBeVisible();
  await expect(tree.getByText('Archived', { exact: true })).toHaveCount(0);
});

test('areas: keeps what was typed when someone else changes the area first', async ({
  page,
  context,
}) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Edit Slemani', exact: true }).click();
  const sheet = page.getByRole('dialog');
  const name = sheet.getByLabel('Name in English');
  await name.fill('Mine');
  await page.evaluate(async () => {
    const areas = await window.uplinkSampleStaff?.listAreas({});
    const slemani = areas?.find((area) => area.name.en === 'Slemani');
    if (!slemani) throw new Error('No sample area Slemani.');
    const { id, version, kind, parentId, aliases, centroid, mapView } = slemani;
    const area = { kind, parentId, aliases, centroid, mapView };
    await window.uplinkSampleStaff?.updateArea(id, {
      version,
      area: { ...area, name: { ...slemani.name, en: 'Theirs' } },
    });
  });
  await sheet.getByRole('button', { name: 'Save the area' }).click();
  const conflict = sheet.getByRole('alert').filter({ hasText: 'Someone else changed' });
  await expect(conflict).toBeVisible();
  await expect(name).toHaveValue('Mine');
  await expectAccessible(page);

  await conflict.getByRole('button', { name: 'Reload' }).press('Enter');
  await expect(conflict).toBeHidden();
  await expect(name).toHaveValue('Theirs');
  await expect(sheet.getByLabel('Name in کوردی')).toBeFocused();
  await name.fill('Mine');
  await sheet.getByRole('button', { name: 'Save the area' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('region', { name: TREE }).getByText('Mine')).toBeVisible();
});

test('areas: an agent can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Agent' }).click();
  await page.keyboard.press('Escape');
  await expect(
    page.getByText('Your role can look at the areas but not change them.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Edit|Archive) / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a governorate' })).toHaveCount(0);
});
