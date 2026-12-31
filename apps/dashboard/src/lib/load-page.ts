/**
 * Loads a page afresh, so nothing of the signed-in member stays in memory (cached answers, open
 * forms). One place, so tests can watch it: jsdom cannot navigate.
 */
export const loadPage = (path: string) => {
  window.location.replace(path);
};

/** The same for the page that is open. Unsaved changes still ask first (`useLeaveGuard`). */
export const reloadPage = () => {
  window.location.reload();
};
