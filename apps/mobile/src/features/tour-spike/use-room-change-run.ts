import { useEffect, useRef, useState } from 'react';

export const RUN_LENGTH = 10;
/** Time in each room for its tiles to load and memory to settle before the next change. */
const DWELL_MS = 6000;
/** A change that takes longer than this has failed, and the run stops. */
export const CHANGE_TIMEOUT_MS = 15_000;

export type RunState = {
  readonly isRunning: boolean;
  /** Milliseconds from asking for a room to the viewer saying it is there. */
  readonly changeTimes: readonly number[];
  /** The run stopped early: a change failed or took too long. */
  readonly hasFailed: boolean;
};

type Asked = { readonly sceneId: string; readonly at: number };

const IDLE: RunState = { isRunning: false, changeTimes: [], hasFailed: false };

/**
 * Walks through `RUN_LENGTH` rooms on its own, for measuring. `goToNext` asks for the next room and
 * returns its id; it is read when it runs, never from an old render. Call `onSceneChanged` on every
 * scene change and `onChangeFailed` when the viewer reports an error. Rooms the visitor opens
 * through a door during a run do not count.
 */
export const useRoomChangeRun = (goToNext: () => string) => {
  const [state, setState] = useState<RunState>(IDLE);
  const next = useRef(goToNext);
  const times = useRef<number[]>([]);
  const asked = useRef<Asked | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => {
    next.current = goToNext;
  });
  useEffect(() => clearTimer, []);

  const stop = (hasFailed: boolean) => {
    clearTimer();
    asked.current = null;
    setState({ isRunning: false, changeTimes: times.current, hasFailed });
  };

  const ask = () => {
    asked.current = { sceneId: next.current(), at: Date.now() };
    timer.current = setTimeout(() => {
      stop(true);
    }, CHANGE_TIMEOUT_MS);
  };

  const start = () => {
    clearTimer();
    times.current = [];
    setState({ isRunning: true, changeTimes: [], hasFailed: false });
    ask();
  };

  const onSceneChanged = (sceneId: string) => {
    const waiting = asked.current;
    if (waiting?.sceneId !== sceneId) return;
    clearTimer();
    asked.current = null;
    times.current = [...times.current, Date.now() - waiting.at];
    const isRunning = times.current.length < RUN_LENGTH;
    setState({ isRunning, changeTimes: times.current, hasFailed: false });
    if (isRunning) timer.current = setTimeout(ask, DWELL_MS);
  };

  const onChangeFailed = () => {
    if (asked.current !== null) stop(true);
  };

  return { state, start, onSceneChanged, onChangeFailed };
};
