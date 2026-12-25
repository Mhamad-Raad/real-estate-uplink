import { describe, expect, it } from 'vitest';
import { LCP_LIMIT_MS, type PerfPage } from './budgets';
import { formatReport, isJsOverBudget, isLcpTooSlow, median, type PageResult } from './report';

const signIn: PerfPage = { name: 'Sign-in', path: '/login', jsLimitKb: 100 };

const resultOf = (lcpRunsMs: number[], jsKb: number): PageResult => ({
  page: signIn,
  lcpRunsMs,
  jsBytes: jsKb * 1024,
});

describe('median', () => {
  it('takes the middle run, whatever the order', () => {
    expect(median([2100, 900, 1500])).toBe(1500);
  });

  it('averages the two middle values of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('refuses an empty list', () => {
    expect(() => median([])).toThrow();
  });
});

describe('limits', () => {
  it('fails at the LCP limit itself, as the gate says "under"', () => {
    expect(isLcpTooSlow(resultOf([LCP_LIMIT_MS - 1, LCP_LIMIT_MS, LCP_LIMIT_MS], 1))).toBe(true);
    expect(
      isLcpTooSlow(resultOf([LCP_LIMIT_MS - 1, LCP_LIMIT_MS - 1, LCP_LIMIT_MS + 900], 1)),
    ).toBe(false);
  });

  it('allows JavaScript up to the page budget and not a byte more', () => {
    expect(isJsOverBudget(resultOf([1000], signIn.jsLimitKb))).toBe(false);
    expect(
      isJsOverBudget({
        ...resultOf([1000], signIn.jsLimitKb),
        jsBytes: signIn.jsLimitKb * 1024 + 1,
      }),
    ).toBe(true);
  });
});

describe('formatReport', () => {
  it('lists each page with its numbers and verdict', () => {
    const report = formatReport([resultOf([1200, 1100, 1300], 10)]);
    expect(report).toContain('| Sign-in (`/login`) | 1.20 s | 1.20 s, 1.10 s, 1.30 s | 10.0 KB |');
    expect(report).toContain('| OK |');
  });

  it('names each limit a page is past', () => {
    expect(formatReport([resultOf([3000, 3000, 3000], 10)])).toContain('| LCP too slow |');
    expect(formatReport([resultOf([3000, 3000, 3000], 101)])).toContain(
      '| LCP too slow, JavaScript over budget |',
    );
  });
});
