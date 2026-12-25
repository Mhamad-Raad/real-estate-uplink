import { LCP_LIMIT_MS, type PerfPage } from './budgets';

export type PageResult = {
  readonly page: PerfPage;
  readonly lcpRunsMs: readonly number[];
  readonly jsBytes: number;
};

export const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  const lower = sorted[middle - 1];
  if (upper === undefined) throw new Error('The median of no values is undefined');
  return sorted.length % 2 === 1 || lower === undefined ? upper : (lower + upper) / 2;
};

export const toKb = (bytes: number) => bytes / 1024;

export const isLcpTooSlow = (result: PageResult) => median(result.lcpRunsMs) >= LCP_LIMIT_MS;

export const isJsOverBudget = (result: PageResult) => toKb(result.jsBytes) > result.page.jsLimitKb;

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
const kb = (value: number) => `${value.toFixed(1)} KB`;
const verdict = (result: PageResult) => {
  const problems = [
    ...(isLcpTooSlow(result) ? ['LCP too slow'] : []),
    ...(isJsOverBudget(result) ? ['JavaScript over budget'] : []),
  ];
  return problems.length === 0 ? 'OK' : problems.join(', ');
};

/** A Markdown table for the CI job summary and the local terminal. */
export const formatReport = (results: readonly PageResult[], data = 'sample data') =>
  [
    `## Dashboard speed (mobile lab run, ${data})`,
    '',
    `Largest contentful paint must stay under ${seconds(LCP_LIMIT_MS)} (median of the runs). ` +
      'JavaScript is the gzip size sent on the first visit.',
    '',
    '| Page | LCP (median) | LCP runs | JavaScript | JavaScript limit | Result |',
    '| --- | --- | --- | --- | --- | --- |',
    ...results.map(
      (result) =>
        `| ${result.page.name} (\`${result.page.path}\`) | ${seconds(median(result.lcpRunsMs))} | ` +
        `${result.lcpRunsMs.map(seconds).join(', ')} | ${kb(toKb(result.jsBytes))} | ` +
        `${kb(result.page.jsLimitKb)} | ${verdict(result)} |`,
    ),
    '',
  ].join('\n');
