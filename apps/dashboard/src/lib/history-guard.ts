type HistoryGuard = (event: PopStateEvent) => void;

let current: HistoryGuard | undefined;

/**
 * Listens for Back and Forward for the whole visit. Called from `instrumentation-client.ts`, before
 * the router starts: Chrome runs the window's listeners in the order they were added, capture or
 * not, so only a listener added first can keep an event from the router.
 */
export const watchHistory = () => {
  window.addEventListener('popstate', (event) => {
    current?.(event);
  });
};

/** Has `guard` see every Back and Forward before the router, until the returned function is called. */
export const setHistoryGuard = (guard: HistoryGuard) => {
  current = guard;
  return () => {
    if (current === guard) current = undefined;
  };
};
