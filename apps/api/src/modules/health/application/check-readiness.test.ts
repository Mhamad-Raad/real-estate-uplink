import { describe, expect, it } from 'vitest';
import { createCheckReadiness, type ReadinessProbe } from './check-readiness.ts';

const ok = (component: string): ReadinessProbe => ({ component, check: () => Promise.resolve() });
const failing = (component: string): ReadinessProbe => ({
  component,
  check: () => Promise.reject(new Error('connection refused')),
});
const silent = (component: string): ReadinessProbe => ({
  component,
  check: () => new Promise(() => undefined),
});

describe('checkReadiness', () => {
  it('is ready when every probe answers', async () => {
    const check = createCheckReadiness([ok('database'), ok('storage')], 100);
    expect(await check()).toEqual({
      ready: true,
      components: [
        { component: 'database', ok: true },
        { component: 'storage', ok: true },
      ],
    });
  });

  it('is ready with no probes', async () => {
    expect(await createCheckReadiness([], 100)()).toEqual({ ready: true, components: [] });
  });

  it('is not ready when a probe fails, and says why', async () => {
    const result = await createCheckReadiness([ok('storage'), failing('database')], 100)();
    expect(result.ready).toBe(false);
    expect(result.components[1]).toMatchObject({
      component: 'database',
      ok: false,
      error: { message: 'connection refused' },
    });
  });

  it('gives up on a probe that does not answer in time', async () => {
    const result = await createCheckReadiness([silent('database')], 20)();
    expect(result.ready).toBe(false);
    expect(result.components[0]).toMatchObject({
      component: 'database',
      ok: false,
      error: { message: 'no answer within 20 ms' },
    });
  });
});
