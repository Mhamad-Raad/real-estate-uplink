import { test } from '@playwright/test';
import { PAGES } from './budgets';
import { measurePages } from './run';

test('dashboard pages load fast enough on a phone', async ({ browser, baseURL }) => {
  await measurePages({ browser, baseURL, title: 'sample data' }, PAGES);
});
