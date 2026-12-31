/** The repo's quality gate: largest contentful paint in a mobile lab run stays under 2.5 s. */
export const LCP_LIMIT_MS = 2500;

/** Each page loads this many times; the median counts, so one slow run on a busy runner does not fail. */
export const RUNS_PER_PAGE = 3;

export type PerfPage = {
  readonly name: string;
  readonly path: string;
  /** The most JavaScript (gzip, as sent) the page may load on a first visit. */
  readonly jsLimitKb: number;
};

/**
 * The pages a staff member opens most. The limits were set on 2026-12-23 at about 15% over the
 * placeholder pages, and kept when the real pages came in and were slimmed down to sign-in 314.1 KB,
 * overview 307.3 KB and houses 320.7 KB. Raise one only on purpose, and say why in the pull request.
 */
export const PAGES: readonly PerfPage[] = [
  { name: 'Sign-in', path: '/login', jsLimitKb: 335 },
  { name: 'Overview', path: '/overview', jsLimitKb: 340 },
  { name: 'Houses list', path: '/houses', jsLimitKb: 340 },
];

/**
 * The script with the sample houses, which nobody downloads once the API serves them. A page that asks
 * for houses in the browser loads it in the sample run (about 25 KB on 2026-12-31).
 */
const SAMPLE_SCRIPT_KB = 26;

/** The limits of the sample run. The run against the real API holds every page to `PAGES`. */
export const SAMPLE_RUN_PAGES: readonly PerfPage[] = PAGES.map((page) =>
  page.path === '/houses' ? { ...page, jsLimitKb: page.jsLimitKb + SAMPLE_SCRIPT_KB } : page,
);
