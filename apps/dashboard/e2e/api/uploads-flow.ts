import { expect, type Page } from '@playwright/test';
import { sampleAreaId } from '@uplink/contracts/samples';
import { readFile } from 'node:fs/promises';
import { API_PORT, MEDIA_ENV } from './setup';

// Files on the real API: sent to its storage through signed links under the page's own content
// policy, checked by the worker, and at last seen by customers.

const PHOTOS = 5;
const PDF = '%PDF-1.4\n% the signed agreement\n%%EOF\n';

type Seen = { readonly url: string; readonly method: string };

/** A real JPEG, large enough to be a photo; each has its own color. */
const drawPhoto = async (page: Page, index: number) => {
  const base64 = await page.evaluate((hue) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1200;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('No canvas');
    context.fillStyle = `hsl(${String(hue)} 60% 50%)`;
    context.fillRect(0, 0, 1600, 1200);
    return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
  }, index * 60);
  return {
    name: `photo-${String(index)}.jpg`,
    mimeType: 'image/jpeg',
    buffer: Buffer.from(base64, 'base64'),
  };
};

const sendPhotos = async (page: Page) => {
  const photos = await Promise.all(
    Array.from({ length: PHOTOS }, (_, index) => drawPhoto(page, index)),
  );
  await page.locator('input[data-kind="photo"]').setInputFiles(photos);
  const shown = page.getByRole('img', { name: /^Photo \d+ of/ });
  await expect(shown).toHaveCount(PHOTOS, { timeout: 60_000 });
  // From the media domain, which the page's policy allows.
  const width = () => shown.first().evaluate((image) => (image as HTMLImageElement).naturalWidth);
  await expect.poll(width).toBeGreaterThan(0);
};

/** The agreement comes back as the file that went up, and its signed address shows nowhere. */
const sendAgreement = async (page: Page, code: string) => {
  await page.locator('input[data-kind="document"]').setInputFiles({
    name: 'signed.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(PDF),
  });
  const open = page.getByRole('button', { name: 'Download the agreement' });
  await expect(open).toBeVisible({ timeout: 60_000 });
  const saved = page.waitForEvent('download');
  await open.click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe(`agreement-${code}.pdf`);
  expect(await readFile(await file.path(), 'utf8')).toBe(PDF);
  expect(await page.content()).not.toContain('X-Amz-');
  expect(page.url()).not.toContain('X-Amz-');
};

const publish = async (page: Page) => {
  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('menuitem', { name: 'Make it Published' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change' }).click();
  await expect(page.getByText('Status changed to Published')).toBeVisible();
};

type PublicPage = { readonly items: readonly { readonly code: string }[] };
type PublicHouse = {
  readonly photos: readonly { readonly variants: readonly { readonly url: string }[] }[];
};

/** Customers find the house with its photos, and nothing of its owner or agreement. */
const expectPublic = async (page: Page, code: string) => {
  const api = `http://127.0.0.1:${String(API_PORT)}/v1/public`;
  const read = async (path: string) => {
    const answer = await page.request.get(`${api}${path}`);
    expect(answer.status(), path).toBe(200);
    return answer.text();
  };
  const city = sampleAreaId('slemani');
  const list = JSON.parse(await read(`/listings?cityId=${city}&q=${code}`)) as PublicPage;
  expect(list.items.map((card) => card.code)).toEqual([code]);
  const detail = await read(`/listings/${code}`);
  expect(detail).not.toMatch(/E2E House Owner|9647500000990|agreement/i);
  const { photos } = JSON.parse(detail) as PublicHouse;
  expect(photos).toHaveLength(PHOTOS);
  expect(photos[0]?.variants.at(-1)?.url).toContain(MEDIA_ENV.MEDIA_PUBLIC_ORIGIN);
};

export const sendsFilesAndPublishes = async (page: Page, code: string) => {
  const sent: Seen[] = [];
  const note = (request: { url: () => string; method: () => string }) => {
    if (request.url().startsWith(MEDIA_ENV.S3_ENDPOINT)) {
      sent.push({ url: request.url(), method: request.method() });
    }
  };
  page.on('request', note);
  await page.goto(`/houses/${code}/photos`);
  await sendPhotos(page);
  await sendAgreement(page, code);
  page.off('request', note);
  // Straight to storage, five photos and the agreement.
  expect(sent.filter(({ method }) => method === 'PUT')).toHaveLength(PHOTOS + 1);
  await publish(page);
  await expectPublic(page, code);
};
