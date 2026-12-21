import { useEffect, useRef, useState } from 'react';

export const RUN_LENGTH = 10;
/** Time in each room for its tiles to load and memory to settle before the next change. */
const DWELL_MS = 6000;

export type RunState = {
  readonly isRunning: boolean;
  /** Milliseconds from asking for a room to the viewer saying it is there. */
  readonly changeTimes: readonly number[];
};

/**
 * Walks through `RUN_LENGTH` rooms on its own, for measuring. Call `onSceneChanged` on every scene
 * change so the run knows when to move on. `goToNext` is read when it runs, never from an old render.
 */
export const useRoomChangeRun = (goToNext: () => void) => {
  const [state, setState] = useState<RunState>({ isRunning: false, changeTimes: [] });
  const next = useRef(goToNext);
  const times = useRef<number[]>([]);
  const askedAt = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    next.current = goToNext;
  });
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const ask = () => {
    askedAt.current = Date.now();
    next.current();
  };

  const start = () => {
    times.current = [];
    setState({ isRunning: true, changeTimes: [] });
    ask();
  };

  const onSceneChanged = () => {
    const started = askedAt.current;
    if (started === null) return;
    askedAt.current = null;
    times.current = [...times.current, Date.now() - started];
    const isRunning = times.current.length < RUN_LENGTH;
    setState({ isRunning, changeTimes: times.current });
    if (isRunning) timer.current = setTimeout(ask, DWELL_MS);
  };

  return { state, start, onSceneChanged };
};
