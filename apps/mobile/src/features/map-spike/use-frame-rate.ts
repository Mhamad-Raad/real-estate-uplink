import { useEffect, useState } from 'react';
import { addFrame, NO_FRAMES, summarizeFrames } from '@/lib/frame-stats';

export type FrameRate = { readonly fps: number; readonly slowFrames: number };

/** Frames per second and slow frames in one window, by the same rule as the glass spike. */
const frameRate = (frameTimes: readonly number[]): FrameRate => {
  const stats = frameTimes.reduce(addFrame, NO_FRAMES);
  return { fps: Math.round(summarizeFrames(stats).averageFps), slowFrames: stats.slowFrames };
};

const WINDOW_MS = 1000;

/**
 * Measures the JavaScript thread with animation frames. The map draws on its own thread, so
 * this shows whether our code keeps up, not how smooth the map itself is.
 */
export const useFrameRate = (): FrameRate => {
  const [rate, setRate] = useState<FrameRate>({ fps: 0, slowFrames: 0 });
  useEffect(() => {
    let frame = 0;
    let last: number | undefined;
    let windowStart = 0;
    let times: number[] = [];
    const tick = (now: number) => {
      if (last === undefined) windowStart = now;
      else times.push(now - last);
      last = now;
      if (now - windowStart >= WINDOW_MS) {
        setRate(frameRate(times));
        times = [];
        windowStart = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return rate;
};
