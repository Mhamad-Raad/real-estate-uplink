'use client';

import { useEffect } from 'react';
import { useStaffAuth } from '@/lib/staff-auth';
import { loadPage } from '@/lib/load-page';

/**
 * Reads the session once per page load from the browser. Server renders read it without moving its
 * end (they cannot pass a new cookie on), so this read is the one that keeps an active member signed
 * in: its refreshed cookie comes back through the dashboard to the browser. A session that ended in
 * the meantime goes to sign-in.
 */
export const SessionKeepAlive = () => {
  const auth = useStaffAuth();
  useEffect(() => {
    auth.getSession().then((session) => {
      if (session === null) loadPage('/login');
    }, reportError);
  }, [auth]);
  return null;
};
