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
 * The pages a staff member opens most. Each limit is the size measured when it was set plus about 15%,
 * rounded up to 5 KB (2026-12-23: sign-in 288.8 KB, overview and houses 293.1 KB). Raise one only on
 * purpose, and say why in the pull request.
 */
export const PAGES: readonly PerfPage[] = [
  { name: 'Sign-in', path: '/login', jsLimitKb: 335 },
  { name: 'Overview', path: '/overview', jsLimitKb: 340 },
  { name: 'Houses list', path: '/houses', jsLimitKb: 340 },
];
