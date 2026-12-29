'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { useStaffAuth } from '@/lib/staff-auth';
import { loadPage } from '@/lib/load-page';

/** Well under a day, after which the API moves the session's end on a read. */
export const SESSION_READ_INTERVAL_MS = 3 * 60 * 60 * 1000;

/**
 * Reads the session from the browser on load, then when the member comes back to the tab or opens
 * another page, at most once in the interval. Server renders read it without moving its end (they
 * cannot pass a new cookie on), so these reads keep an active member signed in, also in a tab that
 * stays open for days: the refreshed cookie comes back through the dashboard to the browser. A
 * session that ended in the meantime goes to sign-in.
 */
export const SessionKeepAlive = () => {
  const auth = useStaffAuth();
  const pathname = usePathname();
  const lastRead = useRef<number>(undefined);
  const readWhenDue = useCallback(() => {
    const now = Date.now();
    if (lastRead.current !== undefined && now - lastRead.current < SESSION_READ_INTERVAL_MS) return;
    lastRead.current = now;
    auth.getSession().then(
      (session) => {
        if (session === null) loadPage('/login');
      },
      (error: unknown) => {
        // Not read, so the next focus or page tries again.
        lastRead.current = undefined;
        reportError(error);
      },
    );
  }, [auth]);
  useEffect(readWhenDue, [readWhenDue, pathname]);
  useEffect(() => {
    window.addEventListener('focus', readWhenDue);
    return () => {
      window.removeEventListener('focus', readWhenDue);
    };
  }, [readWhenDue]);
  return null;
};
