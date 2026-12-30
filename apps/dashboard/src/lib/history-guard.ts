type HistoryGuard = (event: PopStateEvent) => void;

let current: HistoryGuard | undefined;
/** The last number seen. A link to a place on the page makes an entry without one, just after it. */
let lastPosition = 0;

const POSITION = 'uplinkPosition';

const positionIn = (state: unknown) => {
  if (typeof state !== 'object' || state === null || !(POSITION in state)) return undefined;
  return typeof state[POSITION] === 'number' ? state[POSITION] : undefined;
};

/**
 * Older browsers do not say where the tab stands in its history, so each entry gets its number
 * next to the router's own state. The router keeps the functions it finds here and calls them, so
 * every entry it writes passes through.
 */
const numberEntries = () => {
  const { history } = window;
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  const numbered = (state: unknown, position: number): unknown => ({
    ...(typeof state === 'object' ? state : {}),
    [POSITION]: position,
  });
  const here = () => positionIn(history.state) ?? lastPosition + 1;
  history.pushState = (state, unused, url) => {
    const next = here() + 1;
    push(numbered(state, next), unused, url);
    lastPosition = next;
  };
  history.replaceState = (state, unused, url) => {
    const same = here();
    replace(numbered(state, same), unused, url);
    lastPosition = same;
  };
};

/** Where the tab stands in its history; only the difference between two of them means anything. */
export const historyPosition = () =>
  'navigation' in window ? window.navigation.currentEntry?.index : positionIn(history.state);

/**
 * Listens for Back and Forward for the whole visit. Called from `instrumentation-client.ts`, before
 * the router starts: Chrome runs the window's listeners in the order they were added, capture or
 * not, so only a listener added first can keep an event from the router.
 */
export const watchHistory = () => {
  if (!('navigation' in window)) numberEntries();
  window.addEventListener('popstate', (event) => {
    lastPosition = positionIn(event.state) ?? lastPosition;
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
