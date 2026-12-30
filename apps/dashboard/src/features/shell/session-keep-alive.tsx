'use client';

import type { StaffRole } from '@uplink/contracts';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { isSigningOut } from '@/lib/signing-out';
import { useStaffAuth } from '@/lib/staff-auth';
import { toast } from '@/ui';
import { loadPage, reloadPage } from '@/lib/load-page';
import { currentPage, signInPath } from '@/lib/sign-in-path';

/** Well under a day, after which the API moves the session's end on a read. */
export const SESSION_READ_INTERVAL_MS = 3 * 60 * 60 * 1000;

type SessionKeepAliveProps = {
  /** Who this page was drawn for. */
  readonly memberId: string;
  readonly role: StaffRole;
};

/**
 * Reads the session from the browser on load, each time the member comes back to the tab, and when
 * they open another page, at most once in the interval. Server renders read it without moving its
 * end (they cannot pass a new cookie on), so these reads keep an active member signed in, also in a
 * tab that stays open for days: the refreshed cookie comes back through the dashboard to the
 * browser. A session that ended in the meantime goes to sign-in. When another tab signed in as
 * someone else, or the member's role changed, the page loads again: this one still holds the first
 * member's controls and data, while its writes would go out as the second. Each such change is acted
 * on once: whoever stays for unsaved text is not asked again on every return, but told what to do.
 */
export const SessionKeepAlive = ({ memberId, role }: SessionKeepAliveProps) => {
  const auth = useStaffAuth();
  const pathname = usePathname();
  const lastRead = useRef<number>(undefined);
  const isReading = useRef(false);
  /** What the page was last left for. Still being here means the member chose to stay. */
  const leftFor = useRef<string>(undefined);
  const { t } = useTranslation();
  const changedWords = t('dashboard.account.changed');
  const read = useCallback(() => {
    if (isReading.current) return;
    isReading.current = true;
    auth
      .getSession()
      .then(
        (session) => {
          lastRead.current = Date.now();
          if (isSigningOut()) return;
          const now = session === null ? 'nobody' : `${session.staff.id} ${session.staff.role}`;
          if (now === `${memberId} ${role}` || now === leftFor.current) return;
          leftFor.current = now;
          if (session === null) loadPage(signInPath(currentPage()));
          else {
            reloadPage();
            toast.error(changedWords, { id: 'session-changed', duration: Infinity });
          }
        },
        // Not counted as read, so the next focus or page tries again.
        reportError,
      )
      .finally(() => {
        isReading.current = false;
      });
  }, [auth, memberId, role, changedWords]);
  useEffect(() => {
    const last = lastRead.current;
    if (last === undefined || Date.now() - last >= SESSION_READ_INTERVAL_MS) read();
  }, [read, pathname]);
  useEffect(() => {
    window.addEventListener('focus', read);
    return () => {
      window.removeEventListener('focus', read);
    };
  }, [read]);
  return null;
};
