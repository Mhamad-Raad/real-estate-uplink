import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { answerQuestion, expectAccessible, isPhone, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

const TILE = readFileSync(new URL('fixtures/panorama-tile.jpg', import.meta.url));
const BASE = readFileSync(new URL('fixtures/panorama-base.jpg', import.meta.url));
const LEAVE = 'The tour is still being sent. Leave? You can go on later with the same folder.';

/** A made-up export of two rooms, with files beside it that must stay where they are. */
const writeExport = async (folder: string, xml = FIXTURE_XML) => {
  const write = async (path: string, content: string | Buffer) => {
    const at = join(folder, path);
    await mkdir(dirname(at), { recursive: true });
    await writeFile(at, content);
  };
  await write('pano.xml', xml);
  await write('index.html', '<p>not ours</p>');
  await write('media/song.mp3', 'not ours');
  const thirds = [0, 1, 2];
  for (const node of ['node2', 'node5']) {
    for (const face of [0, 1, 2, 3, 4, 5]) {
      for (const [col, row] of thirds.flatMap((a) => thirds.map((b) => [a, b] as const))) {
        await write(
          `tiles/${node}/cf_${String(face)}/l_1/c_${String(col)}/tile_${String(row)}.jpg`,
          TILE,
        );
      }
    }
  }
  return folder;
};

const servePanoramas = (page: Page) =>
  page.route('https://samples.uplink.invalid/tours/**', (route) =>
    route.fulfill({
      contentType: 'image/jpeg',
      body: route.request().url().endsWith('/base.jpg') ? BASE : TILE,
    }),
  );

const folderInput = (page: Page) => page.locator('input[data-kind="tour-folder"]');

/** A house of the sample list that has no tour yet. */
const openHouseWithoutTour = async (page: Page) => {
  await servePanoramas(page);
  await page.goto('/tours');
  const row = page.getByRole('row').filter({ hasText: 'No tour yet' }).first();
  await row.getByRole('link').click();
  await expect(page.getByRole('button', { name: 'Choose the folder' })).toBeVisible();
};

/** Parts that stop halfway, until the page is told to go on. */
const holdParts = (page: Page) =>
  page.evaluate(() => {
    const staff = window.uplinkSampleStaff;
    if (staff === undefined) throw new Error('No sample API');
    Object.assign(staff, {
      sendUploadPart: (_url: string, part: Blob, options?: { onProgress?: (n: number) => void }) =>
        new Promise(() => options?.onProgress?.(Math.floor(part.size / 2))),
    });
  });

test('a folder becomes a draft in the editor, and the packer loads only for it', async ({
  page,
  context,
}, testInfo) => {
  await setPreferenceCookies(context, { locale: 'en' });
  // The export is one level down in what is picked.
  await writeExport(join(testInfo.outputPath('house'), 'output'));
  await openHouseWithoutTour(page);
  await page.waitForLoadState('networkidle');
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await folderInput(page).setInputFiles(testInfo.outputPath('house'));
  await expect(page.getByRole('list', { name: 'Rooms of the tour' })).toContainText('Living Room');
  expect(scripts.length).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: 'Rooms', exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('button', { name: 'Edit Bedroom' })).toBeVisible();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Tour published')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Put in a newer folder' })).toBeVisible();
});

test('a newer folder leaves the published tour until it is published', async ({
  page,
  context,
}, testInfo) => {
  await setPreferenceCookies(context, { locale: 'en' });
  const folder = await writeExport(testInfo.outputPath('output'));
  await servePanoramas(page);
  await page.goto('/houses/UPL-0001/tour');
  await page.getByRole('button', { name: 'Put in a newer folder' }).click();
  await expect(page.getByText('Customers keep the current tour')).toBeVisible();
  await folderInput(page).setInputFiles(folder);
  await expect(page.getByText('Customers do not see the changes yet')).toBeVisible({
    timeout: 20_000,
  });
  const tour = page.getByRole('region').filter({ hasText: 'Rooms: 2' });
  await expect(tour.getByText('Published', { exact: true })).toBeVisible();
});

test('leaving asks first while rooms are sent, and stopping clears them', async ({
  page,
  context,
}, testInfo) => {
  await setPreferenceCookies(context, { locale: 'en' });
  const folder = await writeExport(testInfo.outputPath('output'));
  await openHouseWithoutTour(page);
  await holdParts(page);
  await folderInput(page).setInputFiles(folder);
  await expect(page.getByRole('progressbar', { name: 'Sending the tour' })).toHaveAttribute(
    'aria-valuenow',
    /^(49|50)$/,
  );
  await expect(page.getByText('Keep this page open until every room is sent.')).toBeVisible();
  if (isPhone(page)) await page.getByRole('button', { name: 'Open sections' }).click();
  await answerQuestion(page, 'stay', LEAVE, () =>
    page.getByRole('link', { name: 'Houses' }).first().click(),
  );
  if (isPhone(page)) await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/tours\/UPL-\d+$/);
  await page.getByRole('button', { name: 'Stop adding' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop it' }).click();
  await expect(page.getByRole('button', { name: 'Choose the folder' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add the tour' })).toBeFocused();
});

for (const theme of THEMES) {
  test(`picking a folder, a wrong one and rooms on their way in ckb, ${theme}: accessible`, async ({
    page,
    context,
  }, testInfo) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    const folder = await writeExport(testInfo.outputPath('output'));
    await mkdir(testInfo.outputPath('empty'), { recursive: true });
    await writeFile(testInfo.outputPath('empty/photo.jpg'), TILE);
    await servePanoramas(page);
    await page.goto('/houses/UPL-0001/tour');
    await page.getByRole('button', { name: 'فۆڵدەرێکی نوێتر دابنێ' }).click();
    await folderInput(page).setInputFiles(testInfo.outputPath('empty'));
    await expect(page.getByRole('alert').filter({ hasText: 'pano.xml' })).toBeVisible();
    await expectAccessible(page);
    await holdParts(page);
    await folderInput(page).setInputFiles(folder);
    await expect(page.getByRole('list', { name: 'ژوورەکانی گەشتەکە' })).toBeVisible();
    await expectAccessible(page);
  });
}
