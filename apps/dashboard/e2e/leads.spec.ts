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

const BOARD = 'Leads by status';

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/leads');
  await expect(page.getByRole('region', { name: BOARD })).toBeVisible();
};

const column = (page: Page, status: string) =>
  page.getByRole('region', { name: BOARD }).getByRole('region', { name: status, exact: true });

/** A choice in the panel shows once it is saved, and the panel can be closed again. */
const saved = async (page: Page, name: string, choice: string) => {
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('combobox', { name })).toHaveText(choice);
  await expect(panel.getByRole('button', { name: 'Close' })).toBeEnabled();
};

/** Drags the first new lead to the Contacted column. */
const dragToContacted = async (page: Page) => {
  const handle = column(page, 'New')
    .getByRole('button', { name: /^Drag the lead for/ })
    .first();
  const code = ((await handle.getAttribute('aria-label')) ?? '').replace(
    /^Drag the lead for (.*) to another column$/,
    '$1',
  );
  // On a phone an earlier drag leaves the board scrolled to the next column.
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  const to = await column(page, 'Contacted').boundingBox();
  if (!from || !to) throw new Error('The board is on screen.');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 12 });
  await page.mouse.up();
  return { code };
};

for (const theme of THEMES) {
  test(`leads in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/leads');
    await expect(page.getByRole('region', { name: 'داواکارییەکان بەپێی دۆخ' })).toBeVisible();
    await expectAccessible(page);
    await page
      .getByRole('button', { name: /^کردنەوەی داواکاریی/ })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('moves a lead by its status, assigns it and keeps notes', async ({ page }) => {
    const card = column(page, 'New')
      .getByRole('button', { name: /^Open the lead for/ })
      .first();
    const name = (await card.getAttribute('aria-label')) ?? '';
    await card.click();
    const panel = page.getByRole('dialog');
    await panel.getByLabel('Notes').fill('Wants to visit on Friday.');
    await panel.getByRole('button', { name: 'Save notes' }).click();
    await expect(page.getByText('Lead updated').first()).toBeVisible();
    await page.getByRole('combobox', { name: 'Assigned to' }).last().click();
    await page.getByRole('option', { name: 'Shilan Sample' }).click();
    await saved(page, 'Assigned to', 'Shilan Sample');
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: 'Negotiating' }).click();
    await saved(page, 'Status', 'Negotiating');
    await expect(panel.getByLabel('Notes')).toHaveValue('Wants to visit on Friday.');
    await page.keyboard.press('Escape');
    await expect(column(page, 'Negotiating').getByRole('button', { name })).toBeVisible();
  });

  test('moves a lead by drag and drop', async ({ page }) => {
    const { code } = await dragToContacted(page);
    await expect(page.getByText('Lead moved to Contacted')).toBeVisible();
    await expect(
      column(page, 'Contacted')
        .getByRole('button', { name: `Open the lead for ${code}` })
        .first(),
    ).toBeVisible();
  });

  test('a lead someone else changed first moves on the second drag', async ({ page }) => {
    await page.evaluate(async () => {
      const staff = window.uplinkSampleStaff;
      const lead = (await staff?.listLeads({ status: 'new' }, {}))?.items[0];
      if (!staff || !lead) throw new Error('The samples have a new lead.');
      const { version, status, assignedTo } = lead;
      await staff.updateLead(lead.id, { version, status, assignedTo, notes: 'Theirs' });
    });
    await dragToContacted(page);
    await expect(page.getByText(/^Someone else changed this lead first/)).toBeVisible();
    // The board reads the lead again; the sample API answers after a short wait.
    await expect(async () => {
      await dragToContacted(page);
      await expect(page.getByText('Lead moved to Contacted')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });
  });
});

test('leads: filters by channel', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('combobox', { name: 'Channel' }).click();
  await page.getByRole('option', { name: 'WhatsApp' }).click();
  const board = page.getByRole('region', { name: BOARD });
  await expect(board.getByText('Called', { exact: false })).toHaveCount(0);
  await expect(board.getByText(/^WhatsApp ·/).first()).toBeVisible();
});

test('leads: can be filtered by a member who was switched off', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/team');
  await page.getByRole('switch', { name: 'Shilan Sample can sign in' }).click();
  await expect(page.getByText('Team member updated')).toBeVisible();
  // Moving inside the app keeps the sample data; a reload would start it over.
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  await page.getByRole('link', { name: 'Leads' }).first().click();
  await page.getByRole('combobox', { name: 'Assigned to' }).click();
  await expect(page.getByRole('option', { name: 'Shilan Sample' })).toBeVisible();
});

test('leads: a viewer can look but not move', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Viewer' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Drag the lead for/ })).toHaveCount(0);
  await page
    .getByRole('button', { name: /^Open the lead for/ })
    .first()
    .click();
  await expect(page.getByText('Your role can look at leads but not change them.')).toBeVisible();
});

test('leads: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/leads');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: BOARD })).toBeVisible({ timeout: 10_000 });
});
