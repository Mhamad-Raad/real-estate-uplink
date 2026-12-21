import type { TourScene } from '../src/index.ts';

const tiles = {
  baseUrl: 'https://media.example.com/tours/a/base.jpg',
  tilesUrl: 'https://media.example.com/tours/a/tiles',
  levels: [
    { width: 4096, cols: 8, rows: 4 },
    { width: 8192, cols: 16, rows: 8 },
  ],
};

export const scene = (id: string, links: string[], hotspots: string[] = []): TourScene => ({
  id,
  name: `Room ${id}`,
  initialView: { yaw: 0, pitch: 0 },
  tiles,
  links: links.map((to) => ({ to, yaw: 1, pitch: 0 })),
  hotspots: hotspots.map((hotspotId) => ({ id: hotspotId, yaw: 2, pitch: 0.1, title: 'Info' })),
});

/** Hall ↔ kitchen ↔ garden: every room reachable. */
export const sampleTour = () => ({
  startSceneId: 'hall',
  scenes: [
    scene('hall', ['kitchen'], ['heater']),
    scene('kitchen', ['hall', 'garden']),
    scene('garden', ['kitchen']),
  ],
});
