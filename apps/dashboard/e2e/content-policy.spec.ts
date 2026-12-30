import type { APIRequestContext, Page } from '@playwright/test';
import { LOCALES, setPreferenceCookies, THEMES } from './helpers';
import { CODE, PAGES } from './pages';
import { expect, test } from './test';

const policyOf = async (request: APIRequestContext, path: string) =>
  (await request.get(path)).headers()['content-security-policy'] ?? '';

const nonceIn = (policy: string) => /'nonce-([^']+)'/.exec(policy)?.[1];

test('every answer has a policy: pages one with a nonce of their own', async ({ request }) => {
  const first = await policyOf(request, '/houses');
  const second = await policyOf(request, '/houses');
  expect(first).toContain("frame-ancestors 'none'");
  expect(first).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(nonceIn(second)).not.toBe(nonceIn(first));

  // Someone else's nonce or policy in the request is not used.
  const sent = { 'content-security-policy': "script-src 'nonce-theirs'" };
  const answer = await request.get('/houses', { headers: sent });
  expect(answer.headers()['content-security-policy']).not.toContain('theirs');
  expect(await answer.text()).not.toContain('nonce="theirs"');

  expect(await policyOf(request, '/no-such-page')).toContain("'nonce-");
  expect(await policyOf(request, '/_next/imagine')).toContain("'nonce-");
  const script = /src="(\/_next\/static\/[^"]+\.js[^"]*)"/.exec(await answer.text())?.[1] ?? '';
  for (const path of [script, '/_next/static/none.html', '/v1/docs', '/v1/staff/session']) {
    const policy = await policyOf(request, path);
    expect(policy, path).toContain("default-src 'none'");
    expect(policy, path).not.toContain('nonce');
  }
});

/** Runs in the page as code of ours would; the policy decides what comes of it. */
const tryOnPage = (page: Page, action: () => void) => page.evaluate(action);

test('the browser refuses what the policy leaves out', async ({ page, policyErrors }) => {
  await page.goto('/houses');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const breaches: readonly [string, () => void][] = [
    [
      'script-src',
      () => {
        const box = document.createElement('div');
        box.innerHTML = '<img src="/icon.svg" onload="document.title = \'taken\'">';
        document.body.append(box);
      },
    ],
    [
      'style-src',
      () => {
        const style = document.createElement('style');
        style.textContent = 'body { display: none }';
        document.head.append(style);
      },
    ],
    [
      'img-src',
      () => {
        new Image().src = 'https://elsewhere.invalid/phone.png';
      },
    ],
    [
      'connect-src',
      () => {
        fetch('https://elsewhere.invalid/').catch(() => undefined);
      },
    ],
    [
      'frame-src',
      () => {
        const frame = document.createElement('iframe');
        frame.src = 'https://elsewhere.invalid/';
        document.body.append(frame);
      },
    ],
  ];
  for (const [directive, action] of breaches) {
    await tryOnPage(page, action);
    await expect.poll(() => policyErrors.length, { message: directive }).toBeGreaterThan(0);
    expect(policyErrors.splice(0).join('\n')).toContain(directive);
  }
  expect(await page.title()).not.toBe('taken');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

// Kurdish is covered page by page in pages.spec.ts, in both themes.
for (const locale of LOCALES.filter((name) => name !== 'ckb')) {
  for (const theme of THEMES) {
    test(`every page in ${locale}, ${theme}, keeps to the policy`, async ({ page, context }) => {
      test.setTimeout(120_000);
      await setPreferenceCookies(context, { locale, theme });
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      }
    });
  }
}

test('the house map draws in its worker and loads tiles', async ({ page }) => {
  const TILES = 'https://tiles.openfreemap.org';
  const headers = { 'access-control-allow-origin': '*' };
  await page.route(`${TILES}/**`, (route) =>
    route.request().url() === `${TILES}/planet`
      ? route.fulfill({
          headers,
          json: { tilejson: '3.0.0', tiles: [`${TILES}/one/{z}/{x}/{y}.pbf`], maxzoom: 14 },
        })
      : route.fulfill({ headers, contentType: 'application/x-protobuf', body: '' }),
  );
  const worker = page.waitForEvent('worker');
  const tile = page.waitForRequest((request) => request.url().startsWith(`${TILES}/one/`));
  await page.goto(`/houses/${CODE}/location`);
  expect((await worker).url()).toContain('/_next/static/');
  expect((await (await tile).response())?.status()).toBe(200);
});
