import type { Viewer } from '@photo-sphere-viewer/core';
import { TRANSITION_MS } from './transition.ts';

/** How far a step through a door zooms in, on the viewer's scale of 0 to 100. */
const PUSH = 35;

/** Closest halfway, when both rooms show, and back at `rest` when the new room is alone. */
export const zoomAt = (rest: number, progress: number) =>
  progress >= 1 ? rest : rest + PUSH * Math.sin(Math.PI * progress) ** 2;

/**
 * Zooms toward the door and back out in the next room, during the crossfade. It runs on its own
 * clock and not on the viewer's animation: that one ends zoomed in, stays there when a change is cut
 * short, and stops following the phone. It moves only during a crossfade, when the viewer loads no
 * tiles, so it never asks for larger ones.
 */
export const createDoorZoom = (viewer: Pick<Viewer, 'getZoomLevel' | 'zoom'>) => {
  let isNext = false;
  let run: { readonly rest: number; readonly frame: number } | undefined;

  const stop = () => {
    if (run) cancelAnimationFrame(run.frame);
    run = undefined;
  };
  const end = () => {
    const rest = run?.rest;
    stop();
    if (rest !== undefined) viewer.zoom(rest);
  };
  const begin = () => {
    const rest = viewer.getZoomLevel();
    let startedAt: number | undefined;
    let shown = rest;
    const step = (now: number) => {
      // The visitor pinched: the zoom is theirs from here.
      if (viewer.getZoomLevel() !== shown) {
        run = undefined;
        return;
      }
      startedAt ??= now;
      const progress = (now - startedAt) / TRANSITION_MS;
      viewer.zoom(zoomAt(rest, progress));
      shown = viewer.getZoomLevel();
      run = progress < 1 ? { rest, frame: requestAnimationFrame(step) } : undefined;
    };
    run = { rest, frame: requestAnimationFrame(step) };
  };

  return {
    /**
     * A new change is about to cut the running crossfade short, so the zoom goes back with it. A
     * moment later the viewer would load tiles again, and of the wrong room.
     */
    prepare: (isZooming: boolean) => {
      end();
      isNext = isZooming;
    },
    onPictureArrived: () => {
      if (isNext) begin();
      isNext = false;
    },
    /** Takes the zoom out of a viewer that is going away. */
    stop,
  };
};
