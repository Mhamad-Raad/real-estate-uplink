import type { EquirectangularMultiTilesPanorama } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import type { MarkerConfig } from '@photo-sphere-viewer/markers-plugin';
import type { VirtualTourNode } from '@photo-sphere-viewer/virtual-tour-plugin';
import type { SceneTiles, Tour, TourHotspot } from '@uplink/contracts';
import { tileUrl, usableLevels } from './tiles.ts';

export const panoramaFor = (
  tiles: SceneTiles,
  lowMemory: boolean,
): EquirectangularMultiTilesPanorama => ({
  baseUrl: tiles.baseUrl,
  levels: usableLevels(tiles.levels, lowMemory),
  tileUrl: (col, row, level) => tileUrl(tiles, level, col, row),
});

export type HotspotElement = (hotspot: TourHotspot) => HTMLElement;

/** Turns our tour into the viewer's nodes. Doors and info points get our own elements. */
export const toNodes = (
  tour: Tour,
  lowMemory: boolean,
  hotspotElement: HotspotElement,
): VirtualTourNode[] =>
  tour.scenes.map((scene) => ({
    id: scene.id,
    name: scene.name,
    panorama: panoramaFor(scene.tiles, lowMemory),
    links: scene.links.map(({ to, yaw, pitch }) => ({ nodeId: to, position: { yaw, pitch } })),
    markers: scene.hotspots.map((hotspot): MarkerConfig => ({
      id: hotspot.id,
      position: { yaw: hotspot.yaw, pitch: hotspot.pitch },
      element: hotspotElement(hotspot),
      size: { width: 48, height: 48 },
      anchor: 'center center',
    })),
  }));
