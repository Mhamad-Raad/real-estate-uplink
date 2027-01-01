import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
  answerLeaveQuestion,
  expectAccessible,
  isPhone,
  moveInHistory,
  setPreferenceCookies,
  setSampleFailure,
  setUpSample,
  THEMES,
} from './helpers';
import { expect, test } from './test';

const CODE = 'UPL-0001';
const SHOWN_CODE = `\u2066${CODE}\u2069`;
const BASE = readFileSync(new URL('fixtures/panorama-base.jpg', import.meta.url));
const TILE = readFileSync(new URL('fixtures/panorama-tile.jpg', import.meta.url));

/** Sample panoramas do not exist; the tests serve one small picture for every room. */
const servePanoramas = async (page: Page) => {
  await page.route('https://samples.uplink.invalid/tours/**', (route) =>
    route.fulfill({
      contentType: 'image/jpeg',
      body: route.request().url().endsWith('/base.jpg') ? BASE : TILE,
    }),
  );
};

const openEditor = async (page: Page) => {
  await servePanoramas(page);
  await page.goto(`/tours/${CODE}`);
  await expect(
    page.getByRole('heading', { level: 1, name: `Tour of ${SHOWN_CODE}` }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rooms' })).toBeVisible();
};

const actAs = async (page: Page, role: string) => {
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitemradio', { name: role }).click();
  await page.keyboard.press('Escape');
};

for (const theme of THEMES) {
  test(`the tours list and editor in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await servePanoramas(page);
    await page.goto('/tours');
    await expect(page.getByRole('region', { name: 'خانووەکان و گەشتەکانیان' })).toBeVisible();
    await expectAccessible(page);
    await page.goto(`/tours/${CODE}`);
    await expect(page.getByRole('heading', { name: 'ژوورەکان' })).toBeVisible();
    await expectAccessible(page);
  });
}

/** A name as long as the editor takes, in one piece: nothing may push the page sideways. */
for (const locale of ['ckb', 'en'] as const) {
  test(`a long room name stays inside the editor, ${locale}`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale });
    await servePanoramas(page);
    await page.goto(`/tours/${CODE}`);
    await page.locator('aside fieldset input').first().fill('W'.repeat(80));
    await page.locator('aside fieldset input').last().fill('W'.repeat(80));
    const name = page.locator('aside ol li').first().locator('[title]');
    await expect(name).toHaveAttribute('title', 'W'.repeat(80));
    // Cut at its end, not at its start, whatever way the page reads.
    await expect(name).toHaveCSS('direction', 'ltr');
    const [scroll, client] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(scroll).toBe(client);
  });
}

/** A group of tests in English, where the words are easiest to read in a failure. */
const inEnglish = (title: string, tests: () => void) => {
  test.describe(title, () => {
    test.beforeEach(async ({ context }) => {
      await setPreferenceCookies(context, { locale: 'en' });
    });
    tests();
  });
};

inEnglish('the list', () => {
  test('lists every house and opens the editor of one', async ({ page }) => {
    await page.goto('/tours');
    const table = page.getByRole('region', { name: 'Houses and their tours' });
    await expect(table.getByText('Has a tour').first()).toBeVisible();
    await expect(table.getByText('No tour yet').first()).toBeVisible();
    await servePanoramas(page);
    await table.getByRole('link', { name: `Edit the tour of ${SHOWN_CODE}` }).click();
    await expect(page).toHaveURL(new RegExp(`/tours/${CODE}$`));
    await expect(page.getByRole('button', { name: 'Edit Hall' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});

inEnglish('editing', () => {
  test('renames, reorders, places an info point and a door, and saves', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Move Hall down' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Kitchen' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Edit Kitchen' }).click();
    await page.getByLabel('Name in English').fill('Big kitchen');
    await page.getByLabel('Name in عربي').fill('مطبخ كبير');
    await expect(page.getByRole('button', { name: 'Edit Big kitchen' })).toBeVisible();
    await expect(page.getByText('Unsaved changes')).toBeVisible();

    await page.getByRole('button', { name: 'Add info point' }).click();
    await page.getByRole('button', { name: 'Place at the centre of the view' }).click();
    await expect(page.getByText('Fix these before saving')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await page
      .getByRole('group', { name: 'Info point without a title' })
      .getByLabel('Title in کوردی')
      .fill('سۆبەی گاز');

    await page.getByRole('combobox', { name: 'Door to' }).click();
    await page.getByRole('option', { name: 'Garden' }).click();
    await page.getByRole('button', { name: 'Add door' }).click();
    // Away from the centre, where the new info point sits.
    await page
      .getByRole('application', { name: 'Panorama of Big kitchen' })
      .click({ position: { x: 60, y: 60 } });
    await expect(page.getByRole('button', { name: 'Remove the door to Garden' })).toBeVisible();

    await page.getByRole('button', { name: 'Set start view' }).click();
    await expect(page.getByText('Start view set for Big kitchen')).toBeVisible();
    await page.getByRole('button', { name: 'Make it the start room' }).click();

    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Tour saved')).toBeVisible();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Big kitchen' })).toContainText(
      'Start room',
    );
  });
});

inEnglish('leaving', () => {
  test('asks before leaving with unsaved changes', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Move Hall down' }).click();
    if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
    await answerLeaveQuestion(page, 'stay', () =>
      page.getByRole('link', { name: 'Houses' }).first().click(),
    );
    if (isPhone(page)) await page.keyboard.press('Escape');
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await expect(page).toHaveURL(/\/tours\/UPL-0001$/);
  });

  test('asks before Back drops unsaved changes', async ({ page }) => {
    await servePanoramas(page);
    await page.goto('/tours');
    await page.getByRole('link', { name: `Edit the tour of ${SHOWN_CODE}` }).click();
    await page.getByRole('button', { name: 'Move Hall down' }).click();
    await answerLeaveQuestion(page, 'stay', () => moveInHistory(page, -1));
    await expect(page).toHaveURL(/\/tours\/UPL-0001$/);
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await answerLeaveQuestion(page, 'leave', () => moveInHistory(page, -1));
    await expect(page).toHaveURL(/\/tours$/);
    await expect(page.getByRole('region', { name: 'Houses and their tours' })).toBeVisible();
  });
});

inEnglish('publishing', () => {
  test('hides a tour from customers and publishes it again', async ({ page }) => {
    await openEditor(page);
    await expect(page.getByText('Published', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Hide from customers' }).click();
    await expect(page.getByText('Customers no longer see this tour')).toBeVisible();
    await expect(page.getByText('Draft', { exact: true })).toBeVisible();
    // The button that was pressed is gone; the keyboard goes on from the one in its place.
    const publish = page.getByRole('button', { name: 'Publish' });
    await expect(publish).toBeFocused();
    await publish.press('Enter');
    await expect(page.getByText('Tour published')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('says that customers do not see saved changes, and publishes them', async ({ page }) => {
    await openEditor(page);
    await page.getByLabel('Name in English').fill('Entrance');
    await page.getByLabel('Floor', { exact: true }).fill('1');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Customers do not see the changes yet')).toBeVisible();
    await page.getByRole('button', { name: 'Publish the changes' }).click();
    await expect(page.getByText('Tour published')).toBeVisible();
    await expect(page.getByText('Customers do not see the changes yet')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Hide from customers' })).toBeEnabled();
  });

  test('asks to save before publishing changes', async ({ page }) => {
    await openEditor(page);
    await page.getByLabel('Name in English').fill('Entrance');
    await expect(page.getByRole('button', { name: 'Hide from customers' })).toBeDisabled();
    await expect(page.getByText('Save your changes before publishing or hiding.')).toBeVisible();
  });

  test('saves a room that cannot be reached, and publishes only once it has a door', async ({
    page,
  }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Remove the door to Kitchen' }).click();
    await expect(page.getByText('Kitchen cannot be reached from the start room.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fix these before publishing' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Kitchen' })).toContainText('No door to it');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish the changes' })).toBeDisabled();
    await expect(page.getByText('Fix the problems below before publishing.')).toBeVisible();
    await page.getByRole('button', { name: 'Place a door to Kitchen' }).click();
    await page.getByRole('button', { name: 'Place at the centre of the view' }).click();
    await expect(page.getByText('Kitchen cannot be reached from the start room.')).toBeHidden();
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: 'Publish the changes' }).click();
    await expect(page.getByText('Tour published')).toBeVisible();
  });
});

inEnglish('hiding', () => {
  test('asks before hiding a tour with unpublished changes', async ({ page }) => {
    await openEditor(page);
    await page.getByLabel('Name in English').fill('Entrance');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Customers do not see the changes yet')).toBeVisible();
    const hide = page.getByRole('button', { name: 'Hide from customers' });
    await hide.click();
    const dialog = page.getByRole('dialog', { name: 'Hide this tour from customers?' });
    await expect(dialog).toContainText('they get the changed version');
    await expect(dialog).not.toContainText('must be fixed first');
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Keep showing it' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Published', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Remove the door to Kitchen' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await hide.click();
    await expect(dialog).toContainText('must be fixed first');
    await dialog.getByRole('button', { name: 'Hide it' }).click();
    await expect(page.getByText('Customers no longer see this tour')).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Draft', { exact: true })).toBeVisible();
    // Publishing waits for the door, so its button cannot take the keyboard.
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });
});

inEnglish('preview and panoramas', () => {
  test('previews the tour as customers see it', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Preview' }).click();
    const preview = page.getByRole('dialog', { name: 'Preview, as customers will see it' });
    await expect(preview).toBeVisible();
    // The room list; the door to the kitchen, inside the panorama, has the same name.
    const kitchen = preview.getByRole('list').getByRole('button', { name: 'Kitchen' });
    await kitchen.click();
    await expect(kitchen).toHaveAttribute('aria-current', 'true');
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
  });

  test('says when a room has no panorama yet', async ({ page }) => {
    await page.route('https://samples.uplink.invalid/tours/**', (route) => route.abort());
    await page.goto(`/tours/${CODE}`);
    await expect(page.getByText('This room’s panorama is not available')).toBeVisible();
    await expect(page.getByLabel('Name in English')).toBeEditable();
  });
});

inEnglish('states and roles', () => {
  test('shows the loading state, then the editor', async ({ page }) => {
    await setUpSample(page, { latencyMs: 2000 });
    await servePanoramas(page);
    await page.goto(`/tours/${CODE}`);
    await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Rooms' })).toBeVisible({ timeout: 15_000 });
  });

  test('shows the error state and recovers on retry', async ({ page }) => {
    await setUpSample(page, { failure: 'FORBIDDEN' });
    await servePanoramas(page);
    await page.goto(`/tours/${CODE}`);
    await expect(page.getByRole('alert').getByText('That did not work')).toBeVisible();
    await setSampleFailure(page, null);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Rooms' })).toBeVisible();
  });

  test('a house without a tour, and a code with no house', async ({ page }) => {
    await page.goto('/tours');
    const row = page.getByRole('row').filter({ hasText: 'No tour yet' }).first();
    await row.getByRole('link').click();
    await expect(page.getByRole('button', { name: 'Choose the folder' })).toBeVisible();
    await page.goto('/tours/UPL-9999');
    await expect(page.getByText('No house has this code')).toBeVisible();
    await page.goto('/tours/not-a-code');
    await expect(page.getByText('No house has this code')).toBeVisible();
  });

  test('a viewer sees the tour but cannot change it', async ({ page }) => {
    await openEditor(page);
    await expect(page.getByRole('heading', { name: 'A newer tour' })).toBeVisible();
    await actAs(page, 'Viewer');
    await expect(page.getByText('your role cannot change it')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'A newer tour' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add door' })).toHaveCount(0);
    await expect(page.getByLabel('Name in English')).toBeDisabled();
    await actAs(page, 'Photographer');
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hide from customers' })).toHaveCount(0);
  });
});
