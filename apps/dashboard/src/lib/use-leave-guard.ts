'use client';

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { setHistoryGuard } from './history-guard';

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

/** Where the tab stands in its history; undefined in browsers without the Navigation API. */
const historyIndex = () =>
  'navigation' in window ? window.navigation.currentEntry?.index : undefined;

/**
 * Back and Forward inside the dashboard. The browser has already moved when it tells us, but the
 * router has not drawn the other page yet: a "stay" keeps the event from the router and moves the
 * browser back to where this page is.
 */
const guardHistory = (mayLeave: () => boolean) => {
  const { pathname } = window.location;
  let index = historyIndex();
  let isReturning = false;
  let isLeaving = false;
  const ask = (event: PopStateEvent) => {
    if (window.location.pathname === pathname) {
      // Back where the router still is, so it has nothing to do.
      if (isReturning) event.stopImmediatePropagation();
      isReturning = false;
      isLeaving = false;
      index = historyIndex();
      return;
    }
    // Asked once: more presses while the other page loads go through.
    if (isLeaving || mayLeave()) {
      isLeaving = true;
      return;
    }
    event.stopImmediatePropagation();
    isReturning = true;
    const now = historyIndex();
    // Without the index, take it for Back, the usual press.
    window.history.go(index === undefined || now === undefined ? 1 : index - now);
  };
  return setHistoryGuard(ask);
};

/**
 * Leaving a page with unsaved changes asks first: a reload or closing the tab through the browser's
 * own question; a link, Back or Forward inside the dashboard through ours.
 */
export const useLeaveGuard = (hasChanges: boolean) => {
  const { t } = useTranslation();
  const question = t('dashboard.leaveWarning');
  useEffect(() => {
    if (!hasChanges) return undefined;
    const mayLeave = () => window.confirm(question);
    const stops = [guardUnload(), guardLinks(mayLeave), guardHistory(mayLeave)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [hasChanges, question]);
};
