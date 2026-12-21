import { TOUR_LIMITS, type Tour, type TourScene } from '../src/index.ts';

// Long number texts inside the sphere's limits, like 3.141592653589793e-300.
const LONG_YAW = Math.PI * 1e-300;
const LONG_PITCH = -LONG_YAW;
const direction = { yaw: LONG_YAW, pitch: LONG_PITCH };

const id = (prefix: string, index: number) =>
  `${prefix}-${String(index)}-`.padEnd(TOUR_LIMITS.idLength, 'x');
// Quotes are written as two characters each, the most a valid name can grow.
const name = '"'.repeat(TOUR_LIMITS.nameLength);
const url = (path: string) => {
  const start = `https://media.example.com/${path}/`;
  return start.padEnd(TOUR_LIMITS.urlLength, 'a');
};

const levels = [4096, 8192, 16_384, 32_768].map((width) => ({ width, cols: 128, rows: 64 }));

const scene = (index: number): TourScene => ({
  id: id('room', index),
  name,
  initialView: direction,
  tiles: { baseUrl: url('base'), tilesUrl: url('tiles'), levels },
  links: Array.from({ length: TOUR_LIMITS.linksPerScene }, (_, step) => ({
    ...direction,
    to: id('room', (index + step + 1) % TOUR_LIMITS.scenes),
  })),
  hotspots: Array.from({ length: TOUR_LIMITS.hotspotsPerScene }, (_, spot) => ({
    ...direction,
    id: id(`spot-${String(index)}`, spot),
    title: name,
  })),
});

/** A tour with every list full and every field at its longest. */
export const largestTour = (): Tour => ({
  startSceneId: id('room', 0),
  scenes: Array.from({ length: TOUR_LIMITS.scenes }, (_, index) => scene(index)),
});
