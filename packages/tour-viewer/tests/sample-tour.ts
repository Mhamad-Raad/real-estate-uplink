import type { Tour } from '@uplink/contracts';

const tiles = (id: string) => ({
  baseUrl: `https://media.example.com/${id}/base.jpg`,
  tilesUrl: `https://media.example.com/${id}/tiles`,
  levels: [
    { width: 4096, cols: 8, rows: 4 },
    { width: 8192, cols: 16, rows: 8 },
  ],
});

export const sampleTour: Tour = {
  startSceneId: 'hall',
  scenes: [
    {
      id: 'hall',
      name: 'Hall',
      initialView: { yaw: 1, pitch: 0 },
      tiles: tiles('hall'),
      links: [{ to: 'kitchen', yaw: 2, pitch: -0.1 }],
      hotspots: [{ id: 'heater', yaw: 3, pitch: 0, title: 'Heater' }],
    },
    {
      id: 'kitchen',
      name: '<img src=x onerror=alert(1)>',
      initialView: { yaw: 0, pitch: 0 },
      tiles: tiles('kitchen'),
      links: [{ to: 'hall', yaw: 5, pitch: 0 }],
      hotspots: [],
    },
  ],
};
