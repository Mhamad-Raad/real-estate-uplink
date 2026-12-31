import { describe, expect, it } from 'vitest';
import { planAlerts, settleAlert } from './alert-plan.ts';
import { type BackupProblem, NOTHING_SEEN, type WatchState } from './backup-watch.ts';

const start = new Date('2026-12-30T12:00:00Z').getTime();
const at = (minutes: number) => new Date(start + minutes * 60_000);
const open = (...problems: (readonly [BackupProblem, number])[]) =>
  new Map(problems.map(([problem, minute]) => [problem, at(minute)]));

const DAY = 24 * 60;

/** One mail server and its owners; `round` plans, sends and settles as the worker does. */
const office = (owners = ['a', 'b']) => {
  let state: WatchState = NOTHING_SEEN;
  const rejected = new Set<string>();
  const round = (minute: number, problems: WatchState['open']) => {
    const plan = planAlerts({ ...state, open: problems }, owners, at(minute));
    state = plan.state;
    for (const { to } of plan.alerts) {
      if (!rejected.has(to)) state = settleAlert(state, to, problems, at(minute));
    }
    return plan.alerts.map(({ to, kind }) => `${to} ${kind}`);
  };
  return { round, rejected, owners, state: () => state };
};

describe('planAlerts', () => {
  it('tells everyone once, and once more when it is over', () => {
    const { round, state } = office();
    expect(round(0, open(['late', 0]))).toEqual(['a problem', 'b problem']);
    expect(round(1, open(['late', 0]))).toEqual([]);
    expect(round(2, open())).toEqual(['a recovered', 'b recovered']);
    expect(round(3, open())).toEqual([]);
    expect(state().told.size).toBe(0);
  });

  it('writes again for one more problem, not for one less', () => {
    const { round } = office(['a']);
    round(0, open(['failed', 0]));
    expect(round(1, open(['failed', 0], ['late', 1]))).toEqual(['a problem']);
    expect(round(2, open(['late', 1]))).toEqual([]);
  });

  it('writes again at once for a problem that went away and came back', () => {
    const { round } = office(['a']);
    round(0, open(['failed', 0], ['late', 0]));
    round(1, open(['late', 0]));
    expect(round(2, open(['late', 0], ['failed', 2]))).toEqual(['a problem']);
  });

  it('repeats once a day while it lasts', () => {
    const { round } = office(['a']);
    round(0, open(['late', 0]));
    expect(round(DAY - 1, open(['late', 0]))).toEqual([]);
    expect(round(DAY, open(['late', 0]))).toEqual(['a problem']);
  });

  it('waits longer and longer for a rejected address, up to an hour, without holding up others', () => {
    const { round, rejected } = office();
    rejected.add('a');
    const tries: number[] = [];
    for (let minute = 0; minute < DAY; minute += 1) {
      const sent = round(minute, open(['late', 0]));
      if (sent.includes('a problem')) tries.push(minute);
      expect(sent.includes('b problem')).toBe(minute === 0);
    }
    expect(tries.slice(0, 5)).toEqual([0, 5, 15, 35, 75]);
    expect(tries.length).toBeLessThan(30);
  });

  it('waits the same way with the email that says it is over', () => {
    const { round, rejected } = office(['a']);
    round(0, open(['late', 0]));
    rejected.add('a');
    expect(round(1, open())).toEqual(['a recovered']);
    expect(round(2, open())).toEqual([]);
    rejected.clear();
    expect(round(6, open())).toEqual(['a recovered']);
    expect(round(7, open())).toEqual([]);
  });

  it('says nothing is over to someone who never got the alert', () => {
    const { round, rejected, state } = office(['a']);
    rejected.add('a');
    round(0, open(['late', 0]));
    expect(round(10, open())).toEqual([]);
    expect(state().told.size).toBe(0);
  });

  it('counts an attempt before it is sent, so a second worker does not send it too', () => {
    const problems = open(['late', 0]);
    const first = planAlerts({ ...NOTHING_SEEN, open: problems }, ['a'], at(0));
    expect(first.alerts).toHaveLength(1);
    expect(planAlerts(first.state, ['a'], at(0)).alerts).toEqual([]);
  });

  it('tries at once for a problem that opens while an address waits', () => {
    const { round, rejected } = office(['a']);
    rejected.add('a');
    round(0, open(['late', 0]));
    expect(round(1, open(['late', 0]))).toEqual([]);
    expect(round(2, open(['late', 0], ['failed', 2]))).toEqual(['a problem']);
    expect(round(3, open(['late', 0], ['failed', 2]))).toEqual([]);
  });

  it('keeps what a newer email said when an older one arrives after it', () => {
    const [first, both] = [open(['late', 0]), open(['late', 0], ['failed', 1])];
    const older = planAlerts({ ...NOTHING_SEEN, open: first }, ['a'], at(0));
    const newer = planAlerts({ ...older.state, open: both }, ['a'], at(1));
    expect(newer.alerts).toHaveLength(1);
    // The older one arrives while the newer one is still on its way: nobody sends a third.
    const between = settleAlert(newer.state, 'a', first, at(0));
    expect(planAlerts(between, ['a'], at(2)).alerts).toEqual([]);
    const settled = settleAlert(settleAlert(newer.state, 'a', both, at(1)), 'a', first, at(0));
    expect(planAlerts(settled, ['a'], at(60)).alerts).toEqual([]);
  });

  it('writes nothing twice after the clock was ahead, and repeats a day later', () => {
    const MONTH = 30 * DAY;
    const { round } = office(['a']);
    expect(round(MONTH, open(['late', MONTH]))).toEqual(['a problem']);
    expect(round(0, open(['late', MONTH]))).toEqual([]);
    expect(round(DAY - 1, open(['late', MONTH]))).toEqual([]);
    expect(round(DAY, open(['late', MONTH]))).toEqual(['a problem']);
  });

  it('tries a failed email again within the usual wait after the clock was ahead', () => {
    const MONTH = 30 * DAY;
    const { round, rejected } = office(['a']);
    rejected.add('a');
    round(MONTH, open(['late', MONTH]));
    expect(round(0, open(['late', MONTH]))).toEqual([]);
    expect(round(4, open(['late', MONTH]))).toEqual([]);
    expect(round(5, open(['late', MONTH]))).toEqual(['a problem']);
    expect(round(6, open(['late', MONTH]))).toEqual([]);
  });

  it('forgets someone who is no longer an owner', () => {
    const { round, owners, state } = office(['a', 'b']);
    round(0, open(['late', 0]));
    owners.shift();
    expect(round(1, open())).toEqual(['b recovered']);
    expect(state().told.size).toBe(0);
  });
});
