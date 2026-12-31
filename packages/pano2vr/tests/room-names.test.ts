import { describe, expect, it } from 'vitest';
import { directionFromPano2vr } from '../src/directions.ts';
import { englishPart, roomNames } from '../src/room-names.ts';

describe('englishPart', () => {
  it('keeps the English half of "English / Arabic" titles', () => {
    expect(englishPart('Guest  Room / غرفة الضيوف')).toBe('Guest Room');
    expect(englishPart('Kitchen')).toBe('Kitchen');
  });

  it('drops line breaks, control characters and hidden direction marks', () => {
    expect(englishPart('Guest\nRoom\u0000\u202E\uD800')).toBe('Guest Room');
  });

  it('drops control characters before it joins spaces', () => {
    expect(englishPart('Guest \u0000 \u200B Room')).toBe('Guest Room');
    expect(englishPart('\uFEFFGuest\u061C\u00AD\u2060Room')).toBe('GuestRoom');
  });

  it('keeps the joiner that Kurdish words are written with', () => {
    expect(englishPart('ژووری\u200Cنووستن')).toBe('ژووری\u200Cنووستن');
  });

  it('treats an empty or numbered title as no name, in any digits', () => {
    for (const title of ['', '12', '١٢', '۱۲']) expect(englishPart(title), title).toBe('');
  });

  it.each(['\u200B', '\u2060\u00AD', '\u061C', '\u200C', '\u3164', '-', '…', '😀'])(
    'treats a title with nothing to read in it as no name (%#)',
    (title) => {
      expect(englishPart(title)).toBe('');
      const given = new Map([['node1', title]]);
      expect(roomNames([{ id: 'node1', title: 'Hall' }], given).get('node1')).toBeNull();
    },
  );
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

  it('takes given names first, and answers null for a room with no name', () => {
    const rooms = [
      { id: 'node1', title: '1' },
      { id: 'node2', title: '2' },
    ];
    const both = new Map([
      ['node1', 'Hall / Stairs'],
      ['node2', 'Hall / Stairs'],
    ]);
    expect([...roomNames(rooms, both).values()]).toEqual(['Hall / Stairs 1', 'Hall / Stairs 2']);
    expect([...roomNames(rooms, new Map([['node1', 'Hall']])).values()]).toEqual(['Hall', null]);
  });

  it('never gives two rooms one name, also when a title already ends in a number', () => {
    const titles = ['Bedroom', 'Bedroom', 'Bedroom 1', 'Bedroom 2'];
    const names = roomNames(titles.map((title, index) => ({ id: `node${String(index)}`, title })));
    expect([...names.values()]).toEqual(['Bedroom 3', 'Bedroom 4', 'Bedroom 1', 'Bedroom 2']);
  });

  it('keeps every name within the length a tour allows, its number included', () => {
    // Two units a letter, so a cut in the wrong place would leave half of one.
    const title = '𝐀'.repeat(300);
    const names = roomNames([
      { id: 'node1', title },
      { id: 'node2', title },
    ]);
    expect([...names.values()]).toEqual([`${'𝐀'.repeat(39)} 1`, `${'𝐀'.repeat(39)} 2`]);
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
