import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { MOBILE_DEVICE, throttle } from './throttling';

export type PageLoad = { readonly lcpMs: number; readonly jsBytes: number };

export type StorageState = Exclude<BrowserContextOptions['storageState'], undefined>;

/** How long a page may take to report a largest contentful paint before the run counts as broken. */
const LCP_WAIT_MS = 10_000;

const readLcp = (page: Page) =>
  page.evaluate(
    (waitMs) =>
      new Promise<number>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('The page reported no largest contentful paint'));
        }, waitMs);
        new PerformanceObserver((list) => {
          const latest = list.getEntries().at(-1);
          if (latest === undefined) return;
          clearTimeout(timer);
          resolve(latest.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }),
    LCP_WAIT_MS,
  );

/**
 * JavaScript loaded for the first visit, by its size on the wire (gzip): scripts and the ones the page
 * preloads. Link prefetches in Next 16 fetch only the next page's server data, so no other page's
 * script is counted; if a later version prefetches scripts too, the check errs on the strict side.
 */
const readJsBytes = (page: Page) =>
  page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter(
        (entry): entry is PerformanceResourceTiming =>
          entry instanceof PerformanceResourceTiming &&
          new URL(entry.name).pathname.endsWith('.js'),
      )
      .reduce((total, entry) => total + entry.encodedBodySize, 0),
  );

/**
 * Loads the page once in a new, empty browser profile (no cache) on the throttled phone profile,
 * with only the given cookies (a signed-in session, for the run against the real API).
 */
export const measurePageLoad = async (
  browser: Browser,
  url: string,
  storageState?: StorageState,
): Promise<PageLoad> => {
  const context = await browser.newContext({
    ...MOBILE_DEVICE,
    ...(storageState !== undefined && { storageState }),
  });
  try {
    const page = await context.newPage();
    const outsideRequests: string[] = [];
    page.on('request', (request) => {
      const target = new URL(request.url());
      const isNetwork = target.protocol === 'http:' || target.protocol === 'https:';
      if (isNetwork && target.origin !== new URL(url).origin) outsideRequests.push(request.url());
    });
    await throttle(await context.newCDPSession(page));
    const response = await page.goto(url, { waitUntil: 'load' });
    if (response?.status() !== 200) throw new Error(`${url} answered ${response?.status()}`);
    // On a slow machine the network can rest before the page asks for its data and that data's script.
    await page.waitForFunction(() => document.querySelector('[aria-busy="true"]') === null);
    await page.waitForLoadState('networkidle');
    if (outsideRequests.length > 0) {
      throw new Error(`The page reached outside the test server: ${outsideRequests.join(', ')}`);
    }
    return { lcpMs: await readLcp(page), jsBytes: await readJsBytes(page) };
  } finally {
    await context.close();
  }
};
