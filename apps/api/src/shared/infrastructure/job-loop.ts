import { describeError } from '../kernel/describe-error.ts';
import type { Logger } from '../kernel/logger.ts';

export type Job = { readonly id: string; readonly run: () => Promise<void> };

export type JobLoopOptions = {
  readonly logger: Logger;
  readonly tickMs: number;
  readonly jobs: readonly Job[];
};

/**
 * Runs every job once per tick, one tick at a time. A failing job is logged and does not stop the
 * others. `stop` waits for the running tick to finish.
 */
export const createJobLoop = ({ logger, tickMs, jobs }: JobLoopOptions) => {
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();
  let stopped = false;

  const runJob = async (job: Job) => {
    try {
      await job.run();
    } catch (error) {
      logger.error({ job: job.id, error: describeError(error) }, 'job failed');
    }
  };

  const tick = async () => {
    for (const job of jobs) await runJob(job);
  };

  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      running = tick().then(schedule);
    }, tickMs);
  };

  return {
    start: schedule,
    stop: async () => {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
};
