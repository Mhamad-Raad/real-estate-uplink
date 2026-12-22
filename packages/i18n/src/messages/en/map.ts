import type { LocaleMessages } from '../locale-messages.ts';
import type { map as source } from '../ckb/map.ts';

export const map = {
  map: {
    title: 'Map',
    attribution: 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    attributionHint: 'Shows who made the map data',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
