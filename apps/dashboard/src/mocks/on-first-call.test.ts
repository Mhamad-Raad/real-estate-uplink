import { UplinkApiError } from '@uplink/api-client';
import { describe, expect, it, vi } from 'vitest';
import { loadOnce, onFirstCall } from './on-first-call';

type Counter = { add: (by: number) => Promise<number>; reset: () => Promise<void> };

const counter = (): Counter => {
  let total = 0;
  return {
    add: (by) => Promise.resolve((total += by)),
    reset: () => {
      total = 0;
      return Promise.resolve();
    },
  };
};

const setup = () => {
  const load = vi.fn(() => Promise.resolve(counter()));
  return { load, api: onFirstCall(loadOnce(load)) };
};

describe('an API loaded with its first call', () => {
  it('loads nothing until a method is called, not even when one is read', async () => {
    const { load, api } = setup();
    const { add } = api;
    expect(load).not.toHaveBeenCalled();
    expect(await add(2)).toBe(2);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads once and keeps calls made together in their order', async () => {
    const { load, api } = setup();
    expect(await Promise.all([api.add(1), api.reset(), api.add(5)])).toEqual([1, undefined, 5]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps its methods the same, and lets a test put another in their place', async () => {
    const { api } = setup();
    expect(api.add).toBe(api.add);
    Object.assign(api, { add: () => Promise.resolve(9) });
    expect(await api.add(1)).toBe(9);
  });

  it('says the connection failed when it cannot load, and loads again with the next call', async () => {
    const { load, api } = setup();
    load.mockRejectedValueOnce(new Error('Failed to load chunk'));
    await expect(api.add(1)).rejects.toMatchObject({ code: 'NETWORK' });
    await expect(api.add(1)).resolves.toBe(1);
  });

  it('passes on what a method refuses', async () => {
    const refusal = new UplinkApiError('FORBIDDEN', 'no');
    const api = onFirstCall<Counter>(() =>
      Promise.resolve({ ...counter(), add: () => Promise.reject(refusal) }),
    );
    await expect(api.add(1)).rejects.toBe(refusal);
  });
});
