import type {
  VirtualTourLink,
  VirtualTourNode,
  VirtualTourTransitionOptions,
} from '@photo-sphere-viewer/virtual-tour-plugin';
import type { Tour, ViewerOptions } from '@uplink/contracts';

/** Long enough to read as a crossfade, short enough not to feel slow. */
export const TRANSITION_MS = 900;

/**
 * How the viewer goes from one room to the next. Through a door the view keeps facing the way
 * the visitor walked; a change asked for by the app opens the room at its start view.
 */
export const transitionFor =
  (tour: Tour, { reduceMotion }: Pick<ViewerOptions, 'reduceMotion'>) =>
  (
    toNode: Pick<VirtualTourNode, 'id'>,
    _from?: VirtualTourNode,
    fromLink?: VirtualTourLink,
  ): VirtualTourTransitionOptions => {
    const options: VirtualTourTransitionOptions = {
      showLoader: false,
      effect: 'fade',
      speed: TRANSITION_MS,
      rotation: !reduceMotion && fromLink !== undefined,
    };
    const start = tour.scenes.find(({ id }) => id === toNode.id)?.initialView;
    return fromLink === undefined && start ? { ...options, rotateTo: start } : options;
  };
