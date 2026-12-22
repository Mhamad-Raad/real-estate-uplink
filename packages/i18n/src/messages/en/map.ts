import type { LocaleMessages } from '../locale-messages.ts';
import type { map as source } from '../ckb/map.ts';

export const map = {
  map: {
    title: 'Map',
    attribution: 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    openCluster: 'Open the biggest cluster',
    openPin: 'Open a house',
    clusterOpened: 'Opened {{houses}} at zoom {{zoom}}',
    noCluster: 'No cluster on screen',
    attributionHint: 'Shows who made the map data',
    frameRate_one: 'JS thread: {{fps}} fps, {{count}} slow frame',
    frameRate_other: 'JS thread: {{fps}} fps, {{count}} slow frames',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
