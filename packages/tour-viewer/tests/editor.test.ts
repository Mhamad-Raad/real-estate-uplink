// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { editorMarkers, itemOfMarker, normalizeDirection } from '../src/editor.ts';
import { sampleTour } from './sample-tour.ts';

const [hall, kitchen] = sampleTour.scenes;

describe('normalizeDirection', () => {
  it('keeps yaw within one turn and pitch between down and up', () => {
    expect(normalizeDirection({ yaw: -Math.PI / 2, pitch: 2 })).toEqual({
      yaw: (3 * Math.PI) / 2,
      pitch: Math.PI / 2,
    });
    expect(normalizeDirection({ yaw: 7, pitch: -3 }).yaw).toBeCloseTo(7 - 2 * Math.PI);
    expect(normalizeDirection({ yaw: 1, pitch: 0.2 })).toEqual({ yaw: 1, pitch: 0.2 });
  });
});

describe('itemOfMarker', () => {
  it('reads back the ids the editor gives its markers', () => {
    expect(itemOfMarker('link:3')).toEqual({ kind: 'link', index: 3 });
    expect(itemOfMarker('hotspot:heater')).toEqual({ kind: 'hotspot', id: 'heater' });
  });

  it.each(['link:x', 'hotspot:', 'door:1', ''])('ignores %o', (id) => {
    expect(itemOfMarker(id)).toBeUndefined();
  });
});

describe('editorMarkers', () => {
  if (!hall || !kitchen) throw new Error('The sample has two rooms.');

  it('makes a door named after the room it opens and a dot per info point', () => {
    const markers = editorMarkers(sampleTour, hall);
    expect(markers.map(({ id, position }) => ({ id, position }))).toEqual([
      { id: 'link:0', position: { yaw: 2, pitch: -0.1 } },
      { id: 'hotspot:heater', position: { yaw: 3, pitch: 0 } },
    ]);
    const door = markers[0]?.element;
    expect(door?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(door?.querySelector('img')).toBeNull();
  });

  it('marks only the selected item', () => {
    const markers = editorMarkers(sampleTour, hall, { kind: 'hotspot', id: 'heater' });
    expect(markers.map(({ element }) => element?.classList.contains('uplink-selected'))).toEqual([
      false,
      true,
    ]);
  });

  it('has no markers for a room without doors or info points', () => {
    expect(editorMarkers(sampleTour, { ...kitchen, links: [] })).toEqual([]);
  });
});
