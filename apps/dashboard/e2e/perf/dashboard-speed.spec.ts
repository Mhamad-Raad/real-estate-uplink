import { appendFile } from 'node:fs/promises';
import { type Browser, expect, test } from '@playwright/test';
import { LCP_LIMIT_MS, PAGES, type PerfPage, RUNS_PER_PAGE } from './budgets';
import { measurePageLoad } from './measure';
import {
  formatReport,
  isJsOverBudget,
  isLcpTooSlow,
  median,
  type PageResult,
  toKb,
} from './report';

const measurePage = async (browser: Browser, page: PerfPage, baseURL: string | undefined) => {
  const url = new URL(page.path, baseURL).href;
  // The first request renders the route on the server for the first time; it is not what users get.
  await measurePageLoad(browser, url);
  const loads = [];
  for (let run = 0; run < RUNS_PER_PAGE; run += 1) loads.push(await measurePageLoad(browser, url));
  return {
    page,
    lcpRunsMs: loads.map((load) => load.lcpMs),
    // Every run loads the same build; keeping the largest means a run that missed a script hides nothing.
    jsBytes: Math.max(...loads.map((load) => load.jsBytes)),
  };
};

const writeReport = async (results: readonly PageResult[]) => {
  const report = formatReport(results);
  process.stdout.write(`\n${report}\n`);
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile !== undefined && summaryFile !== '') await appendFile(summaryFile, report);
};

// One test, one page after the other: pages measured side by side would slow each other down, and
// soft checks let every page be measured and reported even when the first one fails.
test('dashboard pages load fast enough on a phone', async ({ browser, baseURL }) => {
  const results: PageResult[] = [];
  try {
    for (const page of PAGES) {
      const result = await test.step(page.name, () => measurePage(browser, page, baseURL));
      results.push(result);
      const lcp = `LCP median ${median(result.lcpRunsMs)} ms (runs ${result.lcpRunsMs.join(', ')})`;
      expect
        .soft(isLcpTooSlow(result), `${page.name}: ${lcp}, limit under ${LCP_LIMIT_MS} ms`)
        .toBe(false);
      const js = `JavaScript ${toKb(result.jsBytes).toFixed(1)} KB gzip, limit ${page.jsLimitKb} KB`;
      expect.soft(isJsOverBudget(result), `${page.name}: ${js}`).toBe(false);
    }
  } finally {
    await writeReport(results);
  }
});
