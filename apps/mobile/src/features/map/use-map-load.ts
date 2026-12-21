import { useEffect, useState } from 'react';

/**
 * Tiles that never arrive raise no error in the map, only a log line. A map still not drawn
 * after this long counts as failed, so the retry is reachable when the network is gone.
 */
export const LOAD_TIMEOUT_MS = 15_000;

type LoadState = 'loading' | 'ready' | 'failed';

/** Loading, drawn or failed, with a retry that starts the map again. */
export const useMapLoad = () => {
  const [state, setState] = useState<LoadState>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (state !== 'loading') return;
    const timer = setTimeout(() => {
      setState('failed');
    }, LOAD_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state, attempt]);
  return {
    state,
    attempt,
    onDrawn: () => {
      setState('ready');
    },
    onFailed: () => {
      setState('failed');
    },
    retry: () => {
      setState('loading');
      setAttempt(attempt + 1);
    },
  };
};
