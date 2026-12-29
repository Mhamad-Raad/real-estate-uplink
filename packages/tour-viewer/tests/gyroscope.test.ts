import type { GyroscopeState } from '@uplink/contracts';
import { describe, expect, it, vi } from 'vitest';
import { followGyroscope } from '../src/gyroscope.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

type Listener = (event: { readonly gyroscopeEnabled: boolean }) => void;

/** A stand-in for the viewer's gyroscope plugin. */
const fakePlugin = ({ isSupported = true, isAllowed = true, isAsking = false } = {}) => {
  let isEnabled = false;
  let listener: Listener = () => undefined;
  const set = (value: boolean) => {
    if (isEnabled === value) return;
    isEnabled = value;
    listener({ gyroscopeEnabled: value });
  };
  return {
    isSupported: () => Promise.resolve(isSupported),
    isEnabled: () => isEnabled,
    start: vi.fn(() => {
      if (!isAllowed) return Promise.reject(new Error('refused'));
      // iOS asks the visitor first; the answer comes a moment later.
      if (isAsking)
        return settle().then(() => {
          set(true);
        });
      set(true);
      return Promise.resolve();
    }),
    stop: () => {
      set(false);
    },
    addEventListener: (_type: 'gyroscope-updated', next: Listener) => {
      listener = next;
    },
  };
};

const setUp = (options?: Parameters<typeof fakePlugin>[0]) => {
  const plugin = fakePlugin(options);
  const states: GyroscopeState[] = [];
  let isChangingRoom = false;
  const gyroscope = followGyroscope(
    plugin,
    () => isChangingRoom,
    (state) => states.push(state),
  );
  return {
    plugin,
    states,
    gyroscope,
    changeRoom: (value: boolean) => {
      isChangingRoom = value;
    },
  };
};

describe('followGyroscope', () => {
  it('turns on and off when the app asks', async () => {
    const { gyroscope, states } = setUp();
    gyroscope.set(true);
    await settle();
    gyroscope.set(false);
    expect(states).toEqual(['on', 'off']);
  });

  it('says when the phone has no motion sensor', async () => {
    const { gyroscope, states, plugin } = setUp({ isSupported: false });
    gyroscope.set(true);
    await settle();
    expect(states).toEqual(['unavailable']);
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it('says when the visitor refused motion access', async () => {
    const { gyroscope, states } = setUp({ isAllowed: false });
    gyroscope.set(true);
    await settle();
    expect(states).toEqual(['denied']);
  });

  it('starts again after a room change, without telling the app it stopped', async () => {
    const { gyroscope, states, plugin, changeRoom } = setUp();
    gyroscope.set(true);
    await settle();
    changeRoom(true);
    plugin.stop();
    changeRoom(false);
    gyroscope.onRoomChanged();
    await settle();
    expect(states).toEqual(['on', 'on']);
    expect(plugin.isEnabled()).toBe(true);
  });

  it('stays off after a drag stopped it', async () => {
    const { gyroscope, states, plugin } = setUp();
    gyroscope.set(true);
    await settle();
    plugin.stop();
    gyroscope.onRoomChanged();
    await settle();
    expect(states).toEqual(['on', 'off']);
    expect(plugin.isEnabled()).toBe(false);
  });

  it('answers off when asked to stop while already off, and on when already on', async () => {
    const { gyroscope, states, plugin } = setUp();
    gyroscope.set(false);
    gyroscope.set(true);
    await settle();
    gyroscope.set(true);
    expect(states).toEqual(['off', 'on', 'on']);
    expect(plugin.start).toHaveBeenCalledTimes(1);
  });

  it('stops again when switched off while the phone was asking', async () => {
    const { gyroscope, states, plugin } = setUp({ isAsking: true });
    gyroscope.set(true);
    await Promise.resolve();
    await Promise.resolve();
    gyroscope.set(false);
    await settle();
    await settle();
    expect(plugin.isEnabled()).toBe(false);
    expect(states).not.toContain('on');
    expect(states.at(-1)).toBe('off');
  });

  it('does not start when the visitor changed their mind before the check ended', async () => {
    const { gyroscope, plugin } = setUp();
    gyroscope.set(true);
    gyroscope.set(false);
    await settle();
    expect(plugin.start).not.toHaveBeenCalled();
  });
});
