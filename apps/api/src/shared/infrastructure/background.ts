import type { Background } from '../kernel/background.ts';
import { describeError } from '../kernel/describe-error.ts';
import type { Logger } from '../kernel/logger.ts';

/**
 * Runs work after the current request, and logs (never throws) a failure. `drain` waits for work
 * still running, for a clean shutdown and for scripts that exit when done.
 */
export const createBackground = (logger: Logger): Background & { drain: () => Promise<void> } => {
  const running = new Set<Promise<void>>();
  return {
    run: (name, work) => {
      const task: Promise<void> = Promise.resolve()
        .then(work)
        .catch((error: unknown) => {
          logger.error({ task: name, error: describeError(error) }, 'background task failed');
        })
        .finally(() => running.delete(task));
      running.add(task);
    },
    drain: async () => {
      await Promise.all([...running]);
    },
  };
};
