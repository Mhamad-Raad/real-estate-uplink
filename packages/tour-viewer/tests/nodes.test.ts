// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { doorElement, hotspotElement } from '../src/elements.ts';
import { panoramaFor, toNodes } from '../src/nodes.ts';
import { sampleTour } from './sample-tour.ts';

const [hall] = sampleTour.scenes;

describe('toNodes', () => {
  const nodes = toNodes(sampleTour, false, hotspotElement);

  it('makes one node per scene with its doors', () => {
    expect(nodes.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'hall', name: 'Hall' },
      { id: 'kitchen', name: '<img src=x onerror=alert(1)>' },
    ]);
    expect(nodes[0]?.links).toEqual([{ nodeId: 'kitchen', position: { yaw: 2, pitch: -0.1 } }]);
  });

  it('turns info points into markers with their ids', () => {
    expect(nodes[0]?.markers?.map(({ id, position }) => ({ id, position }))).toEqual([
      { id: 'heater', position: { yaw: 3, pitch: 0 } },
    ]);
  });
});

describe('panoramaFor', () => {
  it('drops the large level on low memory', () => {
    if (!hall) throw new Error('The sample has a hall.');
    expect(panoramaFor(hall.tiles, true).levels).toHaveLength(1);
    expect(panoramaFor(hall.tiles, false).levels).toHaveLength(2);
  });

  it('builds tile URLs for the level the viewer asks for', () => {
    if (!hall) throw new Error('The sample has a hall.');
    expect(panoramaFor(hall.tiles, false).tileUrl(3, 1, 1)).toBe(
      'https://media.example.com/hall/tiles/1/3_1.jpg',
    );
  });
});

describe('elements', () => {
  it('shows a room name as text, never as markup', () => {
    const door = doorElement('<img src=x onerror=alert(1)>');
    expect(door.querySelector('img')).toBeNull();
    expect(door.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(door.getAttribute('aria-label')).toBe('<img src=x onerror=alert(1)>');
  });

  it('lets the browser pick the direction of the name', () => {
    expect(doorElement('چێشتخانە').querySelector('.uplink-door-name')?.getAttribute('dir')).toBe(
      'auto',
    );
  });

  it('labels an info point with its title', () => {
    const spot = hotspotElement({ id: 'heater', yaw: 0, pitch: 0, title: 'Heater' });
    expect(spot.getAttribute('aria-label')).toBe('Heater');
  });
});
