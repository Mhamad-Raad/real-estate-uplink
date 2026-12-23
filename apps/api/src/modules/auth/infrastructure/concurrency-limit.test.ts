import { describe, expect, it } from 'vitest';
import { createConcurrencyLimit } from './concurrency-limit.ts';

/** Work that finishes, or fails, when the test says. */
const controlled = () => {
  let finish: () => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const done = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return {
    done,
    finish: () => {
      finish();
    },
    fail: (error: Error) => {
      fail(error);
    },
  };
};

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('the concurrency limit', () => {
  it('runs at most two at once, the rest in order', async () => {
    const limit = createConcurrencyLimit(2);
    const works = Array.from({ length: 5 }, controlled);
    const started: number[] = [];
    let running = 0;
    let most = 0;
    const all = works.map((work, index) =>
      limit(async () => {
        started.push(index);
        running += 1;
        most = Math.max(most, running);
        await work.done;
        running -= 1;
      }),
    );
    await settle();
    expect(started).toEqual([0, 1]);
    for (const work of works) {
      work.finish();
      await settle();
    }
    await Promise.all(all);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(most).toBe(2);
  });

  it('frees the slot of a piece of work that throws', async () => {
    const limit = createConcurrencyLimit(2);
    const first = controlled();
    const second = controlled();
    const failing = limit(() => first.done);
    const holding = limit(() => second.done);
    let thirdRan = false;
    const third = limit(() => {
      thirdRan = true;
      return Promise.resolve('third');
    });
    await settle();
    expect(thirdRan).toBe(false);
    first.fail(new Error('hash failed'));
    await expect(failing).rejects.toThrow('hash failed');
    await expect(third).resolves.toBe('third');
    second.finish();
    await holding;
  });
});
