import { appendFile } from 'node:fs/promises';
import { type Browser, expect, test } from '@playwright/test';
import { LCP_LIMIT_MS, type PerfPage, RUNS_PER_PAGE } from './budgets';
import { measurePageLoad, type StorageState } from './measure';
import {
  formatReport,
  isJsOverBudget,
  isLcpTooSlow,
  median,
  type PageResult,
  toKb,
} from './report';

type Run = {
  readonly browser: Browser;
  readonly baseURL: string | undefined;
  /** The cookies a page loads with; none for the sample run. */
  readonly stateFor?: (page: PerfPage) => StorageState | undefined;
  readonly title: string;
};

const measurePage = async ({ browser, baseURL, stateFor }: Run, page: PerfPage) => {
  const url = new URL(page.path, baseURL).href;
  const state = stateFor?.(page);
  // The first request renders the route on the server for the first time; it is not what users get.
  await measurePageLoad(browser, url, state);
  const loads = [];
  for (let run = 0; run < RUNS_PER_PAGE; run += 1) {
    loads.push(await measurePageLoad(browser, url, state));
  }
  return {
    page,
    lcpRunsMs: loads.map((load) => load.lcpMs),
    // Every run loads the same build; keeping the largest means a run that missed a script hides nothing.
    jsBytes: Math.max(...loads.map((load) => load.jsBytes)),
  };
};

const writeReport = async (title: string, results: readonly PageResult[]) => {
  const report = formatReport(results, title);
  process.stdout.write(`\n${report}\n`);
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile !== undefined && summaryFile !== '') await appendFile(summaryFile, report);
};

/**
 * One page after the other: pages measured side by side would slow each other down, and soft
 * checks let every page be measured and reported even when the first one fails.
 */
export const measurePages = async (run: Run, pages: readonly PerfPage[]) => {
  const results: PageResult[] = [];
  try {
    for (const page of pages) {
      const result = await test.step(page.name, () => measurePage(run, page));
      results.push(result);
      const lcp = `LCP median ${median(result.lcpRunsMs)} ms (runs ${result.lcpRunsMs.join(', ')})`;
      expect
        .soft(isLcpTooSlow(result), `${page.name}: ${lcp}, limit under ${LCP_LIMIT_MS} ms`)
        .toBe(false);
      const js = `JavaScript ${toKb(result.jsBytes).toFixed(1)} KB gzip, limit ${page.jsLimitKb} KB`;
      expect.soft(isJsOverBudget(result), `${page.name}: ${js}`).toBe(false);
    }
  } finally {
    await writeReport(run.title, results);
  }
};
