import { Cache, type Viewer } from '@photo-sphere-viewer/core';
import type { VirtualTourLink, VirtualTourNode } from '@photo-sphere-viewer/virtual-tour-plugin';

/**
 * The first images of this many rooms next door are fetched ahead. A room may have 12 doors, and on
 * a slow line all of them would hold up the tiles of the room the visitor is in.
 */
export const PRELOADED_DOORS = 4;

/** Rooms whose pictures a phone short of memory keeps, the open one included. */
const ROOMS_KEPT_IN_LOW_MEMORY = 2;

type Placed = Pick<VirtualTourLink, 'nodeId' | 'position'>;

const yawOf = ({ position }: Placed) =>
  position && 'yaw' in position ? Number(position.yaw) : Number.NaN;

/** How far to turn from one direction to another, whichever way round is shorter. */
const turn = (from: number, to: number) =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** Whether a door is one of those nearest to where the visitor looks. */
export const isDoorAhead = (doors: readonly Placed[], door: Placed, yaw: number) => {
  const own = turn(yaw, yawOf(door));
  const nearer = doors.filter((other) => turn(yaw, yawOf(other)) < own);
  return nearer.length < PRELOADED_DOORS;
};

/**
 * Which rooms the viewer fetches ahead when it opens one. None on a phone short of memory: a door
 * then takes as long as its first image.
 */
export const preloadAhead =
  (yaw: () => number, isLowMemory: () => boolean) =>
  ({ links = [] }: VirtualTourNode, door: VirtualTourLink) =>
    !isLowMemory() && isDoorAhead(links, door, yaw());

/** Lets go of the pictures of the rooms the visitor left. */
export const keepFewRooms = () => {
  Cache.maxItems = ROOMS_KEPT_IN_LOW_MEMORY;
  Cache.purge();
};

/** The library itself clears up only once a minute, and a quick walk passes many rooms in one. */
export const keepFewRoomsWhen = (viewer: Viewer, isLowMemory: () => boolean) => {
  viewer.addEventListener('panorama-loaded', () => {
    if (isLowMemory()) keepFewRooms();
  });
};
