/**
 * Runs at most `max` pieces of work at once; the rest wait their turn, in order. A finished
 * piece, or one that failed, hands its slot straight to the next one waiting.
 */
export const createConcurrencyLimit = (max: number) => {
  let running = 0;
  const waiting: (() => void)[] = [];
  const acquire = async () => {
    if (running < max) {
      running += 1;
      return;
    }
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
