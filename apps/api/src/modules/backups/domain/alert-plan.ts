import type { OpenProblems, Told, WatchState } from './backup-watch.ts';

export type Alert = { readonly to: string; readonly kind: 'problem' | 'recovered' };

const MINUTE_MS = 60_000;
const REPEAT_MS = 24 * 60 * MINUTE_MS;
// The first wait is also how long a worker may take to send its emails before another one, or the
// same one after a restart, takes it that they were not sent.
const FIRST_RETRY_MS = 5 * MINUTE_MS;
// Short enough that a mail server that comes back still tells the owners within the hour.
const LONGEST_RETRY_MS = 60 * MINUTE_MS;

const NEVER_TOLD: Told = { problems: new Map(), at: null, attempts: 0, retryAt: null };

const retryAfter = (attempts: number) =>
  Math.min(FIRST_RETRY_MS * 2 ** Math.min(attempts, 10), LONGEST_RETRY_MS);

const hasNews = (told: Told, open: OpenProblems, now: Date) =>
  told.at === null ||
  now.getTime() - told.at.getTime() >= REPEAT_MS ||
  // The moment it was found tells a problem that came back from the one they know.
  [...open].some(([problem, since]) => told.problems.get(problem)?.getTime() !== since.getTime());

const kindOf = (told: Told, open: OpenProblems, now: Date): Alert['kind'] | null => {
  if (open.size === 0) return told.at === null ? null : 'recovered';
  return hasNews(told, open, now) ? 'problem' : null;
};

/**
 * Who gets an email now. Each one is counted as an attempt before it is sent, and only
 * `settleAlert` clears that: another worker looking a moment later finds nothing to send.
 */
export const planAlerts = (state: WatchState, recipients: readonly string[], now: Date) => {
  const alerts: Alert[] = [];
  const told = new Map<string, Told>();
  for (const to of recipients) {
    const known = state.told.get(to) ?? NEVER_TOLD;
    const kind = kindOf(known, state.open, now);
    if (kind === null) {
      if (known.at !== null) told.set(to, { ...known, attempts: 0, retryAt: null });
    } else if (known.retryAt !== null && known.retryAt.getTime() > now.getTime()) {
      told.set(to, known);
    } else {
      const retryAt = new Date(now.getTime() + retryAfter(known.attempts));
      told.set(to, { ...known, attempts: known.attempts + 1, retryAt });
      alerts.push({ to, kind });
    }
  }
  return { state: { ...state, told }, alerts };
};

/** The email arrived: they know of `problems` now; of none means they know that it is over. */
export const settleAlert = (
  state: WatchState,
  to: string,
  problems: OpenProblems,
  now: Date,
): WatchState => {
  const told = new Map(state.told);
  if (problems.size === 0) told.delete(to);
  else told.set(to, { problems, at: now, attempts: 0, retryAt: null });
  return { ...state, told };
};
