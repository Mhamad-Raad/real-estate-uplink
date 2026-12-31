'use client';

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { historyPosition, setHistoryGuard } from './history-guard';

/** A click on a link to another page of the dashboard, in this tab. */
const isInAppLeave = (event: MouseEvent) => {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement) || link.target === '_blank') return false;
  return link.origin === window.location.origin && link.pathname !== window.location.pathname;
};

const guardUnload = () => {
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
  };
  window.addEventListener('beforeunload', warn);
  return () => {
    window.removeEventListener('beforeunload', warn);
  };
};

const guardLinks = (mayLeave: () => boolean) => {
  const ask = (event: MouseEvent) => {
    if (!isInAppLeave(event) || mayLeave()) return;
    event.preventDefault();
    event.stopPropagation();
  };
  // Capture runs before the router's own click handling.
  document.addEventListener('click', ask, true);
  return () => {
    document.removeEventListener('click', ask, true);
  };
};

/**
 * Back and Forward inside the dashboard. The browser has already moved when it tells us, but the
 * router has not drawn the other page yet: a "stay" keeps the event from the router and moves the
 * browser back to where this page is.
 */
const guardHistory = (mayLeave: () => boolean) => {
  const { pathname } = window.location;
  let position = historyPosition();
  let isReturning = false;
  let isLeaving = false;
  const ask = (event: PopStateEvent) => {
    if (window.location.pathname === pathname) {
      // Back where the router still is, so it has nothing to do.
      if (isReturning) event.stopImmediatePropagation();
      isReturning = false;
      isLeaving = false;
      position = historyPosition();
      return;
    }
    // Asked once: more presses while the other page loads go through.
    if (isLeaving || mayLeave()) {
      isLeaving = true;
      return;
    }
    event.stopImmediatePropagation();
    isReturning = true;
    const now = historyPosition();
    // An entry without a position was not written by the router; take it for Back, the usual press.
    // So is one with this page's own number: going nowhere would reload the page.
    const steps = position === undefined || now === undefined ? 1 : position - now;
    window.history.go(steps === 0 ? 1 : steps);
  };
  return setHistoryGuard(ask);
};

/** Everything on the page that would be lost, each with its question. */
const guards = new Set<{ readonly question: string }>();
let stopWatching: (() => void) | undefined;

/** One question for the whole page, however much is unsaved: that of the newest. */
const mayLeave = () => window.confirm([...guards].at(-1)?.question);

const addGuard = (question: string) => {
  const guard = { question };
  guards.add(guard);
  stopWatching ??= (() => {
    const stops = [guardUnload(), guardLinks(mayLeave), guardHistory(mayLeave)];
    return () => {
      for (const stop of stops) stop();
    };
  })();
  return () => {
    guards.delete(guard);
    if (guards.size > 0) return;
    stopWatching?.();
    stopWatching = undefined;
  };
};

/**
 * Leaving a page with unsaved changes asks first: a reload or closing the tab through the browser's
 * own question; a link, Back or Forward inside the dashboard through ours, or through `words` when
 * more than the changes is at stake. A page may have several; it still asks once.
 */
export const useLeaveGuard = (hasChanges: boolean, words?: string) => {
  const { t } = useTranslation();
  const question = words ?? t('dashboard.leaveWarning');
  useEffect(() => (hasChanges ? addGuard(question) : undefined), [hasChanges, question]);
};

/** After a "yes" that was acted on: the page goes without a second question. */
export const dropLeaveGuards = () => {
  guards.clear();
  stopWatching?.();
  stopWatching = undefined;
};

/** The same question, before something that ends more than the page (signing out), or less (a sheet). */
export const askToLeave = () => guards.size === 0 || mayLeave();

export const hasUnsavedChanges = () => guards.size > 0;
