import { describe, expect, it } from 'vitest';
import { directionFromPano2vr } from '../../scripts/pano2vr/directions.ts';
import { englishPart, roomNames } from '../../scripts/pano2vr/room-names.ts';

describe('englishPart', () => {
  it('keeps the English half of "English / Arabic" titles', () => {
    expect(englishPart('Guest  Room / غرفة الضيوف')).toBe('Guest Room');
    expect(englishPart('Kitchen')).toBe('Kitchen');
  });

  it('treats an empty or numbered title as no name', () => {
    expect(englishPart('')).toBe('');
    expect(englishPart('12')).toBe('');
  });
});

describe('roomNames', () => {
  it('numbers names used more than once, in tour order', () => {
    const names = roomNames([
      { id: 'node1', title: 'Bedroom / غرفة' },
      { id: 'node2', title: 'Kitchen' },
      { id: 'node3', title: 'Bedroom' },
    ]);
    expect([...names.values()]).toEqual(['Bedroom 1', 'Kitchen', 'Bedroom 2']);
  });

  it('takes given names first and fails for a room with none', () => {
    const rooms = [
      { id: 'node1', title: '1' },
      { id: 'node2', title: '2' },
    ];
    expect([...roomNames(rooms, { node1: 'Hall', node2: 'Hall' }).values()]).toEqual([
      'Hall 1',
      'Hall 2',
    ]);
    expect(() => roomNames(rooms, { node1: 'Hall' })).toThrow(/node2 has no name/);
  });
});

describe('directionFromPano2vr', () => {
  it('flips the pan, since Pano2VR turns left as it grows and the viewer turns right', () => {
    expect(directionFromPano2vr({ pan: 0, tilt: 0 })).toEqual({ yaw: 0, pitch: 0 });
    expect(directionFromPano2vr({ pan: -90, tilt: 0 }).yaw).toBeCloseTo(Math.PI / 2);
    expect(directionFromPano2vr({ pan: 90, tilt: 0 }).yaw).toBeCloseTo((3 * Math.PI) / 2);
    expect(directionFromPano2vr({ pan: 540, tilt: 0 }).yaw).toBeCloseTo(Math.PI);
  });

  it('keeps tilt as pitch, within straight up and down', () => {
    expect(directionFromPano2vr({ pan: 0, tilt: 30 }).pitch).toBeCloseTo(Math.PI / 6);
    expect(directionFromPano2vr({ pan: 0, tilt: -120 }).pitch).toBeCloseTo(-Math.PI / 2);
  });
});
