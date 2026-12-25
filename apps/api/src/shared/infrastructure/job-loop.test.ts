import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Logger } from '../kernel/logger.ts';
import { createJobLoop, type Job } from './job-loop.ts';

const silentLogger = (): Logger => {
  const logger: Logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
    child: () => logger,
  };
  return logger;
};

afterEach(() => {
  vi.useRealTimers();
});

describe('createJobLoop', () => {
  it('runs every job once per tick and keeps going after a failure', async () => {
    vi.useFakeTimers();
    const logger = silentLogger();
    const runs: string[] = [];
    const jobs: Job[] = [
      { id: 'broken', run: () => Promise.reject(new Error('boom')) },
      { id: 'prune', run: () => Promise.resolve(void runs.push('prune')) },
    ];
    const loop = createJobLoop({ logger, tickMs: 1000, jobs });
    loop.start();
    await vi.advanceTimersByTimeAsync(2500);
    expect(runs).toEqual(['prune', 'prune']);
    expect(logger.error).toHaveBeenCalledWith(
      { job: 'broken', error: expect.objectContaining({ message: 'boom' }) as unknown },
      'job failed',
    );
    await loop.stop();
  });

  it('waits for a running tick and schedules nothing after stop', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    let calls = 0;
    const slow: Job = {
      id: 'slow',
      run: () =>
        new Promise((resolve) => {
          calls += 1;
          finish = resolve;
        }),
    };
    const loop = createJobLoop({ logger: silentLogger(), tickMs: 100, jobs: [slow] });
    loop.start();
    await vi.advanceTimersByTimeAsync(100);
    const stopped = loop.stop();
    finish();
    await stopped;
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toBe(1);
  });
});
