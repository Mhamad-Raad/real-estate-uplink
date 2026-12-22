/** A frame that takes longer than this missed at least one screen refresh at 60 Hz. */
const SLOW_FRAME_MS = (1000 / 60) * 1.5;

export type FrameRate = { readonly fps: number; readonly slowFrames: number };

/** Frames per second and slow frames, from the times between frames in one window. */
export const frameRate = (frameTimes: readonly number[]): FrameRate => {
  const total = frameTimes.reduce((sum, time) => sum + time, 0);
  return {
    fps: total > 0 ? Math.round((frameTimes.length * 1000) / total) : 0,
    slowFrames: frameTimes.filter((time) => time > SLOW_FRAME_MS).length,
  };
};
