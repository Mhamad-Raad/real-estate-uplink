import { isolateLtr } from '@uplink/i18n';
import type { Page } from '@playwright/test';
import { answerLeaveQuestion, isPhone, moveInHistory, setPreferenceCookies } from './helpers';
import { expect, test } from './test';

test.beforeEach(async ({ context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
});

/** Answers "stay" to whatever `leave` does to close the sheet. */
const stays = (page: Page, leave: () => Promise<void>) => answerLeaveQuestion(page, 'stay', leave);

/** The page knows of the typed text a moment after it is typed; a test is faster than a hand. */
const isUnsaved = (page: Page) =>
  page.waitForFunction(
    () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
  );

test.describe('closing a sheet or dialog gives the keyboard back', () => {
  for (const [path, name] of [
    ['/leads', /^Open the lead for/],
    ['/submissions', `Open ${isolateLtr('SUB-0001')}`],
    ['/home-sections', /^Edit /],
    ['/areas', 'Edit Slemani'],
    ['/team', 'Invite someone'],
  ] as const) {
    test(`on ${path}`, async ({ page }) => {
      await page.goto(path);
      const opener = page.getByRole('button', { name }).first();
      await opener.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }

  test('on the house status, whose menu item is gone', async ({ page }) => {
    await page.goto('/houses/UPL-0010');
    const change = page.getByRole('button', { name: 'Change status' });
    await change.press('Enter');
    await page.getByRole('menuitem', { name: 'Make it In review' }).press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(change).toBeFocused();
  });
});

test('typed text in the area editor is never dropped without a question', async ({ page }) => {
  await page.goto('/overview');
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  await page.getByRole('link', { name: 'Areas', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Slemani', exact: true }).click();
  const sheet = page.getByRole('dialog');
  const name = sheet.getByLabel('Name in English');
  await name.fill('Mine');
  await isUnsaved(page);
  await stays(page, () => page.keyboard.press('Escape'));
  await stays(page, () => page.mouse.click(5, 300));
  await stays(page, () => sheet.getByRole('button', { name: 'Close' }).click());
  await stays(page, () => moveInHistory(page, -1));
  await expect(page).toHaveURL(/\/areas$/);
  await expect(name).toHaveValue('Mine');
  await answerLeaveQuestion(page, 'leave', () => page.keyboard.press('Escape'));
  await expect(sheet).toBeHidden();
  // Nothing is left to ask about.
  await moveInHistory(page, -1);
  await expect(page).toHaveURL(/\/overview$/);
});

test('a half-written invite is asked about, a sent one is not', async ({ page }) => {
  await page.goto('/team');
  await page.getByRole('button', { name: 'Invite someone' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Name').fill('Dana Sample');
  await isUnsaved(page);
  await stays(page, () => page.keyboard.press('Escape'));
  await sheet.getByLabel('Email').fill('dana.sample@example.com');
  await sheet.getByRole('button', { name: 'Send the invite' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'Invite someone' })).toBeFocused();
});

test('a reason for a rejection is asked about before it is dropped', async ({ page }) => {
  await page.goto('/submissions');
  await page.getByRole('button', { name: `Open ${isolateLtr('SUB-0002')}` }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Reject', exact: true }).click();
  const reason = sheet.getByLabel('Why is it rejected?');
  await reason.fill('Sold already');
  await isUnsaved(page);
  await stays(page, () => page.keyboard.press('Escape'));
  await expect(reason).toHaveValue('Sold already');
});
