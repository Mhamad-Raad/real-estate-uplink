/**
 * How far apart the clocks of two looks may be before one of them must have been wrong. A server's
 * clock can jump (a restart before it is synchronised), and what it wrote then lies in the future.
 */
const CLOCK_SLACK_MS = 2 * 60_000;

export const isAhead = (date: Date | null, now: Date) =>
  date !== null && date.getTime() - now.getTime() > CLOCK_SLACK_MS;

/** A remembered moment from the future counts as now: waits begin again, and none lasts longer. */
export const notAhead = (date: Date | null, now: Date) => (isAhead(date, now) ? now : date);
