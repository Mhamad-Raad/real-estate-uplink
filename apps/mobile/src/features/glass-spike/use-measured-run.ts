import { useEffect, useRef, useState } from 'react';
import { runPhase } from './auto-scroll';
import {
  addFrame,
  NO_FRAMES,
  summarizeFrames,
  type FrameStats,
  type FrameSummary,
} from '@/lib/frame-stats';
import { useScrollFrames, type ScrollFramesOptions } from './use-scroll-frames';

export type RunResult = { readonly ui: FrameSummary; readonly js: FrameSummary };

type JsLoop = { frameId: number; startedAt: number; lastAt: number; stats: FrameStats };

/** Counts the frames the JavaScript thread gets to run, through its own frame loop. */
const startJsLoop = (): JsLoop => {
  const loop: JsLoop = { frameId: 0, startedAt: -1, lastAt: -1, stats: NO_FRAMES };
  const tick = (now: number) => {
    if (loop.startedAt < 0) loop.startedAt = now;
    else if (runPhase(now - loop.startedAt) === 'scroll') {
      loop.stats = addFrame(loop.stats, now - loop.lastAt);
    }
    loop.lastAt = now;
    loop.frameId = requestAnimationFrame(tick);
  };
  loop.frameId = requestAnimationFrame(tick);
  return loop;
};

/** One auto-scroll run with frame counts from the UI thread and the JavaScript thread. */
export const useMeasuredRun = <Item>(options: Omit<ScrollFramesOptions<Item>, 'onFinish'>) => {
  const [isRunning, setIsRunning] = useState(false);
  const onDone = useRef<((result: RunResult) => void) | null>(null);
  const jsLoop = useRef<JsLoop | null>(null);

  const { frameCallback, reset } = useScrollFrames({
    ...options,
    onFinish: (ui) => {
      const js = jsLoop.current?.stats ?? NO_FRAMES;
      setIsRunning(false);
      onDone.current?.({ ui: summarizeFrames(ui), js: summarizeFrames(js) });
      onDone.current = null;
    },
  });

  useEffect(() => {
    if (!isRunning) return;
    const loop = startJsLoop();
    jsLoop.current = loop;
    frameCallback.setActive(true);
    return () => {
      cancelAnimationFrame(loop.frameId);
      frameCallback.setActive(false);
    };
  }, [isRunning, frameCallback]);

  const start = (whenDone: (result: RunResult) => void) => {
    if (isRunning) return;
    onDone.current = whenDone;
    reset();
    setIsRunning(true);
  };

  return { isRunning, start };
};
