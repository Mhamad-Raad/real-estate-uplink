import type {
  VirtualTourLink,
  VirtualTourNode,
  VirtualTourTransitionOptions,
} from '@photo-sphere-viewer/virtual-tour-plugin';
import type { Tour, ViewerOptions } from '@uplink/contracts';

/** Long enough to read as a crossfade, short enough not to feel slow. */
export const TRANSITION_MS = 900;

/** Doors zoom, unless the visitor wants less motion or the phone is short of memory. */
export const zoomsThrough = (
  link: VirtualTourLink | undefined,
  { reduceMotion, lowMemory }: ViewerOptions,
) => link !== undefined && !reduceMotion && !lowMemory;

/**
 * How the viewer goes from one room to the next. Through a door the view keeps facing the way
 * the visitor walked; a change asked for by the app opens the room at its start view. With
 * `isZooming` the zoom is left to `createDoorZoom`.
 */
export const transitionFor =
  (tour: Tour, { reduceMotion }: Pick<ViewerOptions, 'reduceMotion'>) =>
  (
    toNode: Pick<VirtualTourNode, 'id'>,
    _from?: VirtualTourNode,
    fromLink?: VirtualTourLink,
    isZooming = false,
  ): VirtualTourTransitionOptions => {
    const options: VirtualTourTransitionOptions = {
      showLoader: false,
      effect: 'fade',
      speed: TRANSITION_MS,
      rotation: !reduceMotion && fromLink !== undefined,
    };
    // Present but empty, or the viewer fills in its own zoom to hold. Its types do not allow that.
    if (isZooming)
      return Object.defineProperty(options, 'zoomTo', { value: undefined, enumerable: true });
    const start = tour.scenes.find(({ id }) => id === toNode.id)?.initialView;
    return fromLink === undefined && start ? { ...options, rotateTo: start } : options;
  };
