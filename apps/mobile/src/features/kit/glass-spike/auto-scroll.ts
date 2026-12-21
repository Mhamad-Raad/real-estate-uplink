/**
 * A measurement run: hold at the top while the list settles, then scroll at one speed, turning at
 * each end, until the time is up. The same on every phone, so runs can be compared.
 */
export type AutoScrollPlan = {
  readonly settleMs: number;
  readonly durationMs: number;
  readonly pointsPerSecond: number;
};

export const AUTO_SCROLL: AutoScrollPlan = {
  settleMs: 1_000,
  durationMs: 20_000,
  pointsPerSecond: 2_000,
};

export type RunPhase = 'settle' | 'scroll' | 'done';

/** `elapsedMs` counts from the start of the run, settling included. */
export const runPhase = (elapsedMs: number, plan: AutoScrollPlan = AUTO_SCROLL): RunPhase => {
  'worklet';
  if (elapsedMs < plan.settleMs) return 'settle';
  return elapsedMs < plan.settleMs + plan.durationMs ? 'scroll' : 'done';
};

export type ScrollState = { readonly offset: number; readonly direction: 1 | -1 };

export const SCROLL_START: ScrollState = { offset: 0, direction: 1 };

/**
 * Moves on by the time one frame took. Slow frames move further, so the speed stays the same
 * however the phone keeps up. `maxOffset` can change while the list measures its rows.
 */
export const stepScroll = (
  { offset, direction }: ScrollState,
  frameMs: number,
  maxOffset: number,
  pointsPerSecond: number = AUTO_SCROLL.pointsPerSecond,
): ScrollState => {
  'worklet';
  if (maxOffset <= 0) return SCROLL_START;
  const start = Math.min(Math.max(offset, 0), maxOffset);
  // Unfold the way down and back up into one line of twice the length, then fold it again.
  const lap = maxOffset * 2;
  const unfolded = direction === 1 ? start : lap - start;
  const position = (unfolded + (Math.max(frameMs, 0) * pointsPerSecond) / 1000) % lap;
  return position <= maxOffset
    ? { offset: position, direction: 1 }
    : { offset: lap - position, direction: -1 };
};
