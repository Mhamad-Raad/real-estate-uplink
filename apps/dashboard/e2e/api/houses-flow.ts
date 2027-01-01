import { type BrowserContext, expect, type Page } from '@playwright/test';
import { expectAccessible } from '../helpers';
import { API_PORT } from './setup';

// Houses on the real API: what one page saves, a fresh page reads back from the database. Steps
// of the one flow in `real-api.spec.ts`, for its signed-in owner.

const TITLE = 'خانووی تاقیکردنەوەی سەرەتا تا کۆتایی';

const pick = async (page: Page, label: string, option: RegExp | string) => {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option }).first().click();
};
const fill = (page: Page, label: string, value: string) =>
  page.getByRole('textbox', { name: label, exact: true }).first().fill(value);

const addHouse = async (page: Page) => {
  await page.goto('/houses');
  await page.getByRole('link', { name: 'Add a house' }).click();
  await expect(page).toHaveURL(/\/houses\/new$/);
  await pick(page, 'Area', /Sarchnar/);
  await fill(page, 'Built area (m²)', '250');
  await fill(page, 'Bedrooms', '4');
  await fill(page, 'Bathrooms', '3');
  await fill(page, 'Owner name', 'E2E House Owner');
  await fill(page, 'Owner mobile number', '0750 000 0990');
  await fill(page, 'Official price', '150000');
  await fill(page, 'Price through us', '145000');
  await fill(page, 'Latitude', '35.5745');
  await fill(page, 'Longitude', '45.3905');
  await fill(page, 'Title', TITLE);
  await fill(page, 'Description', 'خانوویەک بۆ تاقیکردنەوە.');
  await page.getByRole('button', { name: 'Add the house' }).click();
  await expect(page).toHaveURL(/\/houses\/UPL-\d{4,}$/);
  return new URL(page.url()).pathname.split('/').at(-1) ?? '';
};

const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Save changes' }).click();
};

/** The History tab tells the real changes made above, newest first, and not the samples' log. */
const expectHouseHistory = async (page: Page) => {
  // The page itself is a section too: the card is the innermost one.
  const history = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'House history' }) })
    .last();
  const entries = history.getByRole('listitem').filter({ has: page.locator('time') });
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText('Price changed');
  await expect(entries.nth(0)).toContainText(/Our price: from .*\$145,000.* to .*\$140,000/);
  await expect(entries.nth(1)).toContainText('Changed: Photographer');
  await expect(entries.nth(2)).toContainText('Created');
  await expectAccessible(page);
};

/** A new house is saved, edited from two pages, sent to review and found again. Answers its code. */
export const addsAndEditsAHouse = async (page: Page, context: BrowserContext) => {
  const code = await addHouse(page);
  await expect(page.getByRole('textbox', { name: 'Owner name' })).toHaveValue('E2E House Owner');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Owner name' })).toHaveValue('E2E House Owner');
  await expectAccessible(page);

  const photographer = page.getByRole('combobox', { name: 'Photographer', exact: true });
  await expect(photographer).toHaveText('No one');
  await pick(page, 'Photographer', 'Rebin');
  await expect(page.getByText('Photographer saved')).toBeVisible();
  await page.reload();
  await expect(photographer).toHaveText(/Rebin/);

  // Someone else saves the price while this page is open: this page says so and changes nothing.
  const other = await context.newPage();
  await page.goto(`/houses/${code}/prices`);
  await other.goto(`/houses/${code}/prices`);
  await fill(other, 'Price through us', '140000');
  await save(other);
  await expect(other.getByText('Changes saved')).toBeVisible();
  await other.close();
  await fill(page, 'Price through us', '139000');
  await save(page);
  const conflict = page.getByRole('alert').filter({ hasText: 'Someone else saved this house' });
  await conflict.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('textbox', { name: 'Price through us' })).toHaveValue('140000');

  await page.goto(`/houses/${code}/history`);
  await expect(page.getByRole('heading', { name: 'Price history' })).toBeVisible();
  await expect(page.getByText(/Our price.*\$145,000.*\$140,000/).first()).toBeVisible();
  await expectHouseHistory(page);

  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('menuitem', { name: 'Make it In review' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change' }).click();
  await expect(page.getByText('Not ready to publish yet:')).toBeVisible();

  await page.goto('/houses?status=in_review');
  const row = page.getByRole('row').filter({ hasText: code });
  await expect(row).toContainText('$140,000');
  // A house customers may not see yet is not in the public list or at its own address.
  const publicApi = `http://127.0.0.1:${String(API_PORT)}/v1/public/listings`;
  expect((await page.request.get(`${publicApi}/${code}`)).status()).toBe(404);
  return code;
};

/** A new photo order is kept, and customers get it. */
export const ordersPhotos = async (page: Page) => {
  const coverForCustomers = async () => {
    const url = `http://127.0.0.1:${String(API_PORT)}/v1/public/listings/UPL-0001`;
    const house = (await (await page.request.get(url)).json()) as { photos: { id: string }[] };
    return house.photos[0]?.id;
  };
  const before = await coverForCustomers();
  await page.goto('/houses/UPL-0001/photos');
  const heard = (words: string) =>
    expect(page.getByText(words, { exact: true })).toBeAttached({ timeout: 1000 });
  await page.getByRole('button', { name: 'Move photo 2' }).focus();
  await page.keyboard.press('Space');
  await heard('The photo moved to place 2.');
  await expect(async () => {
    await page.keyboard.press('ArrowLeft');
    await heard('The photo moved to place 1.');
  }).toPass();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Save order' }).click();
  await expect(page.getByText('Photo order saved')).toBeVisible();
  await expect.poll(coverForCustomers).not.toBe(before);
};
