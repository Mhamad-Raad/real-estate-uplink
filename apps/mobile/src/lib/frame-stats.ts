/** One frame at 60 fps. */
export const FRAME_BUDGET_MS = 1000 / 60;
/** Frame times wobble a little even when nothing is dropped, so a frame is slow only past this. */
const JITTER_MS = 1;

export type FrameStats = {
  readonly frames: number;
  readonly totalMs: number;
  readonly slowFrames: number;
  readonly worstMs: number;
};

export const NO_FRAMES: FrameStats = { frames: 0, totalMs: 0, slowFrames: 0, worstMs: 0 };

/** Adds the time one frame took. Runs on the UI thread too, so it allocates one small object. */
export const addFrame = (stats: FrameStats, frameMs: number): FrameStats => {
  'worklet';
  if (!Number.isFinite(frameMs) || frameMs <= 0) return stats;
  return {
    frames: stats.frames + 1,
    totalMs: stats.totalMs + frameMs,
    slowFrames: stats.slowFrames + (frameMs > FRAME_BUDGET_MS + JITTER_MS ? 1 : 0),
    worstMs: Math.max(stats.worstMs, frameMs),
  };
};

export type FrameSummary = {
  readonly averageFps: number;
  /** Share of frames over the 60 fps budget, 0 to 100. */
  readonly slowPercent: number;
  readonly worstMs: number;
  readonly frames: number;
};

export const summarizeFrames = ({ frames, totalMs, slowFrames, worstMs }: FrameStats) =>
  ({
    averageFps: totalMs > 0 ? (frames * 1000) / totalMs : 0,
    slowPercent: frames > 0 ? (slowFrames * 100) / frames : 0,
    worstMs,
    frames,
  }) satisfies FrameSummary;
