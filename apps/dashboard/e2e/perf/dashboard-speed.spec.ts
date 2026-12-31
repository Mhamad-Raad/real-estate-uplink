import { test } from '@playwright/test';
import { SAMPLE_RUN_PAGES } from './budgets';
import { measurePages } from './run';

test('dashboard pages load fast enough on a phone', async ({ browser, baseURL }) => {
  await measurePages({ browser, baseURL, title: 'sample data' }, SAMPLE_RUN_PAGES);
});
