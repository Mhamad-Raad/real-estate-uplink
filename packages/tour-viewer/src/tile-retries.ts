import type { Viewer } from '@photo-sphere-viewer/core';

/** How long to wait before each new try, in milliseconds. */
const WAITS = [1_000, 4_000] as const;

type LoadImage = Viewer['textureLoader']['loadImage'];

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Asks again for a tile that failed, as on a weak signal. The library never does, so that part of
 * the room would stay blurred until the visitor leaves it. The first image of a room, whose own
 * address is its key, is not tried again here: when it fails the app offers to try again.
 * `isOpen` says whether the room the tile belongs to is still the one on screen.
 */
export const withTileRetries =
  (load: LoadImage, isOpen: (room: string) => boolean): LoadImage =>
  async (url, onProgress, room) => {
    if (room === undefined || room === url) return load(url, onProgress, room);
    for (const ms of WAITS) {
      try {
        return await load(url, onProgress, room);
      } catch (error) {
        if (isAbort(error)) throw error;
        await wait(ms);
        if (!isOpen(room)) throw error;
      }
    }
    return load(url, onProgress, room);
  };

/** Has the viewer try its tiles again. */
export const retryTiles = (viewer: Viewer) => {
  const { textureLoader } = viewer;
  const load = textureLoader.loadImage.bind(textureLoader);
  // The types leave out that there is no picture before the first room and after the viewer is gone.
  const roomOnScreen = () => (viewer.state.textureData as { cacheKey?: string } | null)?.cacheKey;
  textureLoader.loadImage = withTileRetries(load, (room) => room === roomOnScreen());
};
