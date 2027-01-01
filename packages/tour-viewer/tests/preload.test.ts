// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isDoorAhead, PRELOADED_DOORS } from '../src/preload.ts';

/** Twelve doors, one every 30 degrees, the first straight ahead. */
const doors = Array.from({ length: 12 }, (_, at) => ({
  nodeId: `room-${String(at)}`,
  position: { yaw: (at * Math.PI) / 6, pitch: 0 },
}));

const ahead = (yaw: number) =>
  doors.filter((door) => isDoorAhead(doors, door, yaw)).map(({ nodeId }) => nodeId);

describe('isDoorAhead', () => {
  it('picks the doors nearest to where the visitor looks, also across the start of the circle', () => {
    expect(ahead(0.05)).toEqual(['room-0', 'room-1', 'room-2', 'room-11']);
    expect(ahead(Math.PI + 0.05)).toEqual(['room-5', 'room-6', 'room-7', 'room-8']);
  });

  it('takes every door of a room with few', () => {
    const few = doors.slice(0, PRELOADED_DOORS);
    expect(few.every((door) => isDoorAhead(few, door, 3))).toBe(true);
  });
});
