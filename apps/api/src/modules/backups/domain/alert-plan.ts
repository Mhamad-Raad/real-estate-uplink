import type { OpenProblems, Told, WatchState } from './backup-watch.ts';
import { notAhead } from './clock.ts';

export type Alert = { readonly to: string; readonly kind: 'problem' | 'recovered' };

const MINUTE_MS = 60_000;
const REPEAT_MS = 24 * 60 * MINUTE_MS;
// The first wait is also how long a worker may take to send its emails before another one, or the
// same one after a restart, takes it that they were not sent.
const FIRST_RETRY_MS = 5 * MINUTE_MS;
// Short enough that a mail server that comes back still tells the owners within the hour.
const LONGEST_RETRY_MS = 60 * MINUTE_MS;

const NEVER_TOLD: Told = { problems: new Map(), at: null, attempts: 0, triedAt: null };

/**
 * Whether the last attempt is still on its way, or failed too short ago. A problem found after that
 * attempt does not wait for it: it may be a worse one.
 */
const isWaiting = ({ attempts, triedAt }: Told, open: OpenProblems, now: Date) => {
  if (triedAt === null) return false;
  const [tried, current] = [triedAt.getTime(), now.getTime()];
  const isNews = [...open.values()].some(
    (since) => since.getTime() > tried && since.getTime() <= current,
  );
  const wait = Math.min(FIRST_RETRY_MS * 2 ** Math.min(attempts - 1, 10), LONGEST_RETRY_MS);
  return !isNews && current < tried + wait;
};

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
    const stored = state.told.get(to) ?? NEVER_TOLD;
    const known = {
      ...stored,
      at: notAhead(stored.at, now),
      triedAt: notAhead(stored.triedAt, now),
    };
    const kind = kindOf(known, state.open, now);
    if (kind === null) {
      if (known.at !== null) told.set(to, { ...known, attempts: 0, triedAt: null });
    } else if (isWaiting(known, state.open, now)) {
      told.set(to, known);
    } else {
      told.set(to, { ...known, attempts: known.attempts + 1, triedAt: now });
      alerts.push({ to, kind });
    }
  }
  return { state: { ...state, told }, alerts };
};

/**
 * The email planned at `plannedAt` arrived: they know of `problems` now; of none means they know
 * that it is over. Two emails can cross, so what a later one said, or will say, is kept.
 */
export const settleAlert = (
  state: WatchState,
  to: string,
  problems: OpenProblems,
  plannedAt: Date,
): WatchState => {
  const known = state.told.get(to) ?? NEVER_TOLD;
  const isLater = (date: Date | null) => date !== null && date.getTime() > plannedAt.getTime();
  if (isLater(known.at)) return state;
  const { attempts, triedAt } = isLater(known.triedAt) ? known : NEVER_TOLD;
  const isOver = problems.size === 0;
  const told = new Map(state.told);
  if (isOver && triedAt === null) told.delete(to);
  else told.set(to, { problems, at: isOver ? null : plannedAt, attempts, triedAt });
  return { ...state, told };
};
