import { test } from '@playwright/test';
import { setPreferenceCookies } from '../helpers';
import { firstSignIn } from '../api/owner-flow';
import { PAGES } from './budgets';
import type { StorageState } from './measure';
import { measurePages } from './run';

// The same pages and limits against the real API on a throwaway database
// (playwright.perf-api.config.ts): every signed-in page checks the session with the API on the
// server first. Houses and areas come from the API, the overview's numbers are still sample data.
const REAL_PAGES = [...PAGES, { name: 'Areas', path: '/areas', jsLimitKb: 340 }];

test('dashboard pages load fast enough on a phone against the real API', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext();
  await setPreferenceCookies(context, { locale: 'en' });
  await firstSignIn(await context.newPage());
  // Measured in the default language, like the sample run.
  await context.clearCookies({ name: 'locale' });
  const signedIn: StorageState = await context.storageState();
  await context.close();
  await measurePages(
    {
      browser,
      baseURL,
      title: 'real API',
      // The sign-in page is measured signed out: signed in, it sends the member on.
      stateFor: (page) => (page.path === '/login' ? undefined : signedIn),
    },
    REAL_PAGES,
  );
});
