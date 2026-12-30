import type { Viewer } from '@photo-sphere-viewer/core';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';

/**
 * Has the tour plugin give up the room on its way, as it does when a newer room is asked for.
 * Without this its next step runs on a viewer that is gone, and fails where nobody can catch it.
 * The library has no call for it, so this sets the field its steps check.
 */
const forgetRoomOnItsWay = (viewer: Viewer) => {
  // The types leave out that the editor has no such plugin.
  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin) as VirtualTourPlugin | null;
  const state: unknown = tour ? Reflect.get(tour, 'state') : undefined;
  if (typeof state === 'object' && state !== null) Reflect.set(state, 'loadingNode', null);
};

/**
 * Loads a room again when its first image was cancelled by someone else. The library's file loader
 * shares one request between everyone who asks for the same image, on the whole page. So a room
 * opened right after its request was cancelled (a viewer taken away and put back, or the same room
 * with smaller tiles) joins the cancelled request and never arrives. Asking once more, after that
 * request has ended, starts a new one. A destroyed viewer asks for nothing more.
 */
export const keepNewestLoad = (viewer: Viewer) => {
  const load = viewer.setPanorama.bind(viewer);
  const destroy = viewer.destroy.bind(viewer);
  let newest = 0;
  viewer.setPanorama = async (panorama: unknown, options) => {
    newest += 1;
    const own = newest;
    const isDone = await load(panorama, options);
    return isDone || own !== newest ? isDone : load(panorama, options);
  };
  viewer.destroy = () => {
    newest += 1;
    forgetRoomOnItsWay(viewer);
    destroy();
  };
};
