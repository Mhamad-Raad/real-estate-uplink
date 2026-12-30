import type { BrowserContext, Page } from '@playwright/test';
import {
  expectAccessible,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const ref = (reference: string) => `\u2066${reference}\u2069`;

const openSubmission = async (page: Page, reference: string) => {
  await page.getByRole('button', { name: `Open ${ref(reference)}` }).click();
  const panel = page.getByRole('dialog', { name: `Submission ${ref(reference)}` });
  await expect(panel).toBeVisible();
  return panel;
};

const pick = async (page: Page, label: string, option: string) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
};

for (const theme of THEMES) {
  test(`submissions in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/submissions');
    await expect(
      page.getByRole('region', { name: 'ئەو خانووانەی خاوەنەکانیان بۆیان ناردووین' }),
    ).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: `کردنەوەی ${ref('SUB-0001')}` }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

const openInEnglish = async (page: Page, context: BrowserContext) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/submissions');
  await expect(page.getByRole('region', { name: 'Houses owners sent us' })).toBeVisible();
};

test.describe('in English', () => {
  test.beforeEach(async ({ context, page }) => {
    await openInEnglish(page, context);
  });

  test('filters by status', async ({ page }) => {
    await pick(page, 'Show', 'Visit planned');
    const table = page.getByRole('region', { name: 'Houses owners sent us' });
    await expect(table.getByRole('row')).toHaveCount(2);
    await expect(table.getByText(ref('SUB-0004'))).toBeVisible();
    await pick(page, 'Show', 'Every status');
    await expect(table.getByRole('row')).toHaveCount(7);
  });

  test('assigns, walks the steps and links the house it became', async ({ page }) => {
    const panel = await openSubmission(page, 'SUB-0001');
    await pick(page, 'Assigned to', 'Karwan Sample');
    await expect(page.getByText('Submission updated').first()).toBeVisible();
    await panel.getByRole('button', { name: 'We called the owner' }).click();
    await expect(panel.getByText('Contacted', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: 'A visit is planned' }).click();
    await expect(panel.getByText('Visit planned', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: 'It became a house' }).click();
    await panel.getByRole('button', { name: 'Link the house' }).click();
    await expect(panel.getByText('Write the code of a house we have.')).toBeVisible();
    await panel.getByLabel('Code of the house it became').fill('upl 10');
    await expect(panel.getByText(/^Links to: /)).toBeVisible();
    await panel.getByRole('button', { name: 'Link the house' }).click();
    await expect(panel.getByText('Became a house', { exact: true })).toBeVisible();
    await expect(panel.getByText('Nothing more to do here.')).toBeVisible();
  });

  test('rejects only with a reason', async ({ page }) => {
    const panel = await openSubmission(page, 'SUB-0002');
    await panel.getByRole('button', { name: 'Reject', exact: true }).click();
    await panel.getByRole('button', { name: 'Reject the submission' }).click();
    await expect(panel.getByText('Write a reason first.')).toBeVisible();
    await panel.getByLabel('Why is it rejected?').fill('The owner sold it already.');
    await panel.getByRole('button', { name: 'Reject the submission' }).click();
    await expect(panel.getByText('Rejected: The owner sold it already.')).toBeVisible();
  });
});

test('submissions: a viewer can look but not change', async ({ page, context }) => {
  await openInEnglish(page, context);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: 'Viewer' }).click();
  await page.keyboard.press('Escape');
  const panel = await openSubmission(page, 'SUB-0001');
  await expect(
    panel.getByText('Your role can look at submissions but not change them.'),
  ).toBeVisible();
  await expect(panel.getByRole('button', { name: 'We called the owner' })).toHaveCount(0);
});

test('submissions: loading, then error with a retry that works', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await setUpSample(page, { latencyMs: 1500, failure: 'FORBIDDEN' });
  await page.goto('/submissions');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
  await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible({
    timeout: 10_000,
  });
  await setSampleFailure(page, null);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: 'Houses owners sent us' })).toBeVisible({
    timeout: 10_000,
  });
});
