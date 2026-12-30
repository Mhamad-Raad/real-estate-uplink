import type { Page } from '@playwright/test';
import { answerLeaveQuestion, expectAccessible, setPreferenceCookies } from './helpers';
import { expect, test } from './test';

const PHOTOS = '/houses/UPL-0001/photos';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

const photo = (name: string, bytes = JPEG) => ({ name, mimeType: 'image/jpeg', buffer: bytes });
const pickPhotos = (page: Page, ...files: ReturnType<typeof photo>[]) =>
  page.locator('input[data-kind="photo"]').setInputFiles(files);
const photosShown = (page: Page) => page.getByRole('img', { name: /^Photo \d+ of/ });

/** Parts that never arrive, so a file stays on its way. */
const holdParts = (page: Page) =>
  page.evaluate(() => {
    const staff = window.uplinkSampleStaff;
    if (staff === undefined) throw new Error('No sample API');
    Object.assign(staff, {
      sendUploadPart: (_url: string, part: Blob, options?: { onProgress?: (n: number) => void }) =>
        new Promise(() => options?.onProgress?.(Math.floor(part.size / 2))),
    });
  });

test('a photo is sent, checked and joins the house, and the uploader loads only then', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto(PHOTOS);
  await expect(photosShown(page).first()).toBeVisible();
  const before = await photosShown(page).count();
  await page.waitForLoadState('networkidle');
  const loaded = scripts.length;
  await pickPhotos(page, photo('front.jpg'), photo('phone.heic', Buffer.from('0000ftypheic')));
  await expect(page.getByRole('list', { name: 'Files on their way' })).toContainText('front.jpg');
  expect(scripts.length).toBeGreaterThan(loaded);
  await expect(page.getByRole('alert').filter({ hasText: 'phone.heic' })).toContainText('JPEG');
  await expectAccessible(page);
  await expect(photosShown(page)).toHaveCount(before + 1, { timeout: 15_000 });
});

test('leaving while a photo is sent asks first, and cancelling it leaves nothing', async ({
  page,
  context,
}) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto(PHOTOS);
  await expect(photosShown(page).first()).toBeVisible();
  await holdParts(page);
  await pickPhotos(page, photo('front.jpg'));
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  await answerLeaveQuestion(page, 'stay', () => page.getByRole('link', { name: 'Prices' }).click());
  await expect(page).toHaveURL(new RegExp(`${PHOTOS}$`));
  await page.getByRole('button', { name: /^Cancel .*front\.jpg/ }).click();
  await expect(page.getByRole('list', { name: 'Files on their way' })).toHaveCount(0);
});

test('the agreement downloads as a file named after the house', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto(PHOTOS);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the agreement' }).click();
  expect((await download).suggestedFilename()).toBe('agreement-UPL-0001.pdf');
  await expect(page).toHaveURL(new RegExp(`${PHOTOS}$`));
});

for (const locale of ['ckb', 'ar'] as const) {
  test(`files on their way read right to left and pass the scan, ${locale}`, async ({
    page,
    context,
  }) => {
    await setPreferenceCookies(context, { locale });
    await page.goto(PHOTOS);
    await expect(page.locator('input[data-kind="photo"]')).toBeAttached();
    await holdParts(page);
    await pickPhotos(page, photo('front.jpg'), photo('empty.jpg', Buffer.alloc(0)));
    await expect(page.getByRole('progressbar')).toBeVisible();
    await expectAccessible(page);
    // A Latin file name keeps to the side the page starts on.
    const refused = page.getByRole('alert').getByText('empty.jpg');
    const gap = await refused.evaluate((name) => {
      const row = name.closest('li')?.getBoundingClientRect();
      return Math.abs((row?.right ?? 0) - name.getBoundingClientRect().right);
    });
    expect(gap).toBeLessThan(2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}
