import type { Page } from '@playwright/test';
import { expectAccessible, moveInHistory, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

const NEEDED = 'ئەم خانەیە پێویستە.';
const save = (page: Page) => page.getByRole('button', { name: 'زیادکردنی خانووەکە' }).click();

const fill = (page: Page, label: string, value: string) =>
  page.getByRole('textbox', { name: label, exact: true }).first().fill(value);

/** The last area of a long list, which only shows after scrolling inside it. */
const pickLastArea = async (page: Page) => {
  await page.getByRole('combobox', { name: 'ناوچە', exact: true }).click();
  await page.getByRole('option').last().click();
};

const fillIn = async (page: Page) => {
  await pickLastArea(page);
  await fill(page, 'ڕووبەری بینا (م²)', '250');
  await fill(page, 'ژووری نوستن', '4');
  await fill(page, 'گەرماو', '3');
  await fill(page, 'ناوی خاوەن', 'Sample Owner');
  await fill(page, 'ژمارەی مۆبایلی خاوەن', '٠٧٥٠ ٠٠٠ ٠٩٩٠');
  await fill(page, 'نرخی فەرمی', '150000');
  await fill(page, 'نرخ لە ڕێگەی ئێمەوە', '145000');
  await fill(page, 'هێڵی پانی', '35.5745');
  await fill(page, 'هێڵی درێژی', '45.3905');
  await fill(page, 'ناونیشان', 'خانووی نوێ');
  await fill(page, 'وەسف', 'خانوویەکی نوێ.');
};

test.beforeEach(async ({ context }) => {
  await setPreferenceCookies(context, { locale: 'ckb' });
});

for (const theme of THEMES) {
  test(`an empty new house names what is needed and passes the scan, ${theme}`, async ({
    page,
    context,
  }) => {
    await setPreferenceCookies(context, { theme });
    await page.goto('/houses/new');
    await save(page);
    await expect(page.getByText(NEEDED).first()).toBeVisible();
    // The keyboard goes to the first field that can take it, near the top.
    await expect(page.getByRole('textbox', { name: 'ڕووبەری بینا (م²)' })).toBeFocused();
    await expectAccessible(page);
  });
}

test('the map has no pin until there is a position', async ({ page }) => {
  await page.goto('/houses/new');
  const map = page.getByRole('region', { name: 'نەخشەی شوێنی خانوو' });
  await expect(map.locator('canvas')).toBeVisible();
  await expect(map.locator('.maplibregl-marker')).toHaveCount(0);
  await fill(page, 'هێڵی پانی', '35.5745');
  await fill(page, 'هێڵی درێژی', '45.3905');
  await expect(map.locator('.maplibregl-marker')).toHaveCount(1);
  await fill(page, 'هێڵی پانی', '');
  await expect(map.locator('.maplibregl-marker')).toHaveCount(0);
  await fill(page, 'هێڵی پانی', '35.5745');
  await expect(map.locator('.maplibregl-marker')).toHaveCount(1);
});

test('a new house is added from the table and opens in the editor', async ({ page }) => {
  await page.goto('/houses');
  await page.getByRole('link', { name: 'زیادکردنی خانوو' }).click();
  await expect(page).toHaveURL(/\/houses\/new$/);
  await fillIn(page);
  await save(page);
  await expect(page).toHaveURL(/\/houses\/UPL-0021$/);
  await expect(page.getByRole('textbox', { name: 'ناوی خاوەن' })).toHaveValue('Sample Owner');
});

test('after several lost answers the user can check the houses and start over', async ({
  page,
}) => {
  await page.goto('/houses/new');
  await fillIn(page);
  await page.evaluate(() => {
    window.uplinkSampleControls?.setFailure('NETWORK');
  });
  await save(page);
  const again = page.getByRole('button', { name: 'دووبارە هەوڵ بدەوە' });
  const startOver = page.getByRole('button', { name: 'لەوێ نییە، زیادی بکە' });
  for (let tries = 0; tries < 3; tries += 1) {
    await expect(startOver).toBeHidden();
    await expect(again).toBeEnabled();
    await again.click();
  }
  await expect(page.getByRole('link', { name: 'پەڕەی خانووەکان بکەرەوە' })).toBeVisible();
  await page.evaluate(() => {
    window.uplinkSampleControls?.setFailure(null);
  });
  await startOver.click();
  await expect(page.getByRole('textbox', { name: 'ناوی خاوەن' })).toBeEnabled();
  await save(page);
  await expect(page).toHaveURL(/\/houses\/UPL-0021$/);
});

test('a lost answer locks the form until the house opens, and leaving asks first', async ({
  page,
}) => {
  await page.goto('/houses');
  await page.getByRole('link', { name: 'زیادکردنی خانوو' }).click();
  await fillIn(page);
  await page.evaluate(() => {
    window.uplinkSampleControls?.setFailure('NETWORK');
  });
  await save(page);
  await expect(page.getByText('هێشتا نازانین خانووەکە زیادکرا یان نا.')).toBeVisible();
  // What was sent stays as it is until the answer is known.
  await expect(
    page.getByRole('textbox', { name: 'ناوی خاوەن', includeHidden: true }),
  ).toBeDisabled();
  const asked = page.waitForEvent('dialog').then(async (dialog) => {
    await dialog.dismiss();
    return dialog.message();
  });
  await moveInHistory(page, -1);
  expect(await asked).toContain('لەوانەیە خانووەکە زیادکرابێت.');
  await expect(page).toHaveURL(/\/houses\/new$/);
  await page.evaluate(() => {
    window.uplinkSampleControls?.setFailure(null);
  });
  await page.getByRole('button', { name: 'دووبارە هەوڵ بدەوە' }).click();
  await expect(page).toHaveURL(/\/houses\/UPL-0021$/);
});

test('a role that cannot add houses gets no button', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses');
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Viewer' }).click();
  await expect(page.getByRole('link', { name: 'Add a house' })).toHaveCount(0);
});
