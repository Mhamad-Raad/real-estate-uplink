import { ServerBusyError } from '../../../shared/kernel/errors.ts';

export type ConcurrencyLimitOptions = {
  /** How many run at once. */
  readonly running: number;
  /** How many may wait; past that, work is refused at once. */
  readonly waiting: number;
  /** What a refusal tells the client to wait. */
  readonly retryAfterSeconds: number;
};

/**
 * Runs at most `running` pieces of work at once; the rest wait their turn, in order, and past
 * `waiting` of them new work is refused with `ServerBusyError`, so a flood cannot pile up
 * memory and time. A finished piece, or one that failed, hands its slot to the next one waiting.
 */
export const createConcurrencyLimit = (options: ConcurrencyLimitOptions) => {
  let running = 0;
  const waiting: (() => void)[] = [];
  const acquire = async () => {
    if (running < options.running) {
      running += 1;
      return;
    }
    if (waiting.length >= options.waiting) throw new ServerBusyError(options.retryAfterSeconds);
    await new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  };
  const release = () => {
    const next = waiting.shift();
    if (next === undefined) running -= 1;
    else next();
  };
  return async <T>(work: () => Promise<T>): Promise<T> => {
    await acquire();
    try {
      return await work();
    } finally {
      release();
    }
  };
};
