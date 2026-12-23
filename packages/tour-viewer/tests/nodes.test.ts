// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { doorElement, hotspotElement } from '../src/elements.ts';
import { createLocalFiles, MAX_LOCAL_CHARACTERS } from '../src/local-files.ts';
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

describe('local files', () => {
  const JPEG = 'data:image/jpeg;base64,/9j/';

  it('draws a file the app gave instead of asking the network', () => {
    if (!hall) throw new Error('The sample has a hall.');
    const files = createLocalFiles();
    files.add(hall.tiles.baseUrl, JPEG);
    files.add('https://media.example.com/hall/tiles/1/3_1.jpg', `${JPEG}AA==`);
    const panorama = panoramaFor(hall.tiles, false, files);
    expect(panorama.baseUrl).toBe(JPEG);
    expect(panorama.tileUrl(3, 1, 1)).toBe(`${JPEG}AA==`);
    expect(panorama.tileUrl(0, 0, 1)).toBe('https://media.example.com/hall/tiles/1/0_0.jpg');
  });

  it('keeps every other URL as it is', () => {
    const nodes = toNodes(sampleTour, false, hotspotElement, createLocalFiles());
    expect(nodes[0]?.panorama).toMatchObject({ baseUrl: hall?.tiles.baseUrl });
  });

  it('holds a bounded number of files', () => {
    const files = createLocalFiles();
    const added = Array.from({ length: 300 }, (_, index) =>
      files.add(`https://media.example.com/${String(index)}.jpg`, JPEG),
    );
    expect(added.filter(Boolean)).toHaveLength(256);
    expect(files.add('https://media.example.com/0.jpg', JPEG)).toBe(true);
  });

  it('holds a bounded amount of data, counting a replaced file once', () => {
    const files = createLocalFiles();
    const big = `${JPEG}${'A'.repeat(MAX_LOCAL_CHARACTERS / 2)}`;
    expect(files.add('https://media.example.com/a.jpg', big)).toBe(true);
    expect(files.add('https://media.example.com/a.jpg', big)).toBe(true);
    expect(files.add('https://media.example.com/b.jpg', big)).toBe(false);
    expect(files.add('https://media.example.com/b.jpg', JPEG)).toBe(true);
  });
});

describe('elements', () => {
  it('draws an arrow inside the door ring', () => {
    expect(
      doorElement('Kitchen').querySelector('.uplink-door-ring .uplink-door-arrow'),
    ).not.toBeNull();
  });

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
