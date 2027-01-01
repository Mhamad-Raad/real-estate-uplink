import { expect, type Page } from '@playwright/test';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { folderInput, writeExport } from '../tour-folder';
import { API_PORT, MEDIA_ENV } from './setup';

// A tour on the real API: its folder read by the browser, the rooms sent to storage as packs, made
// into panoramas by the worker, and at last walked through by customers.

/** The made-up export with faces large enough for a panorama: 1536 px, in 512 px tiles. */
const LARGE_XML = FIXTURE_XML.replaceAll('"288"', '"1536"')
  .replaceAll('"144"', '"768"')
  .replaceAll('"128"', '"512"');
const TILE_PIXELS = 512 + 2;

const drawTile = async (page: Page) => {
  const base64 = await page.evaluate((size) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('No canvas');
    context.fillStyle = 'hsl(265 60% 50%)';
    context.fillRect(0, 0, size, size);
    return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
  }, TILE_PIXELS);
  return Buffer.from(base64, 'base64');
};

type PublicScene = { readonly name: string; readonly tiles: { readonly baseUrl: string } };
type PublicTour = { readonly scenes: readonly PublicScene[] };

const publicTour = async (page: Page, code: string) => {
  const url = `http://127.0.0.1:${String(API_PORT)}/v1/public/listings/${code}/tour?locale=en`;
  const answer = await page.request.get(url);
  if (answer.status() === 404) return undefined;
  expect(answer.status()).toBe(200);
  return (await answer.json()) as PublicTour;
};

export const sendsATourAndPublishes = async (page: Page, code: string, folder: string) => {
  await page.goto(`/tours/${code}`);
  await writeExport(folder, await drawTile(page), LARGE_XML);
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().startsWith(MEDIA_ENV.S3_ENDPOINT)) {
      sent.push(request.url());
    }
  });
  await folderInput(page).setInputFiles(folder);
  await expect(page.getByRole('list', { name: 'Rooms of the tour' })).toBeVisible();
  // The worker makes the panoramas; the draft then takes the place of the import.
  await expect(page.getByRole('button', { name: 'Edit Bedroom' })).toBeVisible({
    timeout: 120_000,
  });
  // One pack for each room, and nothing else of the folder.
  expect(sent).toHaveLength(2);
  await expect(page.locator('canvas').first()).toBeVisible();
  expect(await publicTour(page, code)).toBeUndefined();

  await page.getByLabel('Floor', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Tour published')).toBeVisible();
  const tour = await publicTour(page, code);
  expect(tour?.scenes).toHaveLength(2);
  expect(tour?.scenes[0]?.tiles.baseUrl).toContain(MEDIA_ENV.MEDIA_PUBLIC_ORIGIN);

  // Customers keep what was published until the changes are published too.
  await page.getByLabel('Name in English').fill('Family room');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Customers do not see the changes yet')).toBeVisible();
  expect(await publicTour(page, code)).toEqual(tour);
  await page.getByRole('button', { name: 'Publish the changes' }).click();
  await expect(page.getByText('Customers do not see the changes yet')).toHaveCount(0);
  const names = (await publicTour(page, code))?.scenes.map(({ name }) => name);
  expect(names).toEqual(['Family room', 'Bedroom']);
};
