'use client';

import type { StaffRole } from '@uplink/contracts';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { leaveForSignIn } from '@/lib/leave-for-sign-in';
import { leaveForSession, sessionChange, settleSession } from '@/lib/session-change';
import { useStaffAuth } from '@/lib/staff-auth';
import { toast } from '@/ui';
import { reloadPage } from '@/lib/load-page';

/** Well under a day, after which the API moves the session's end on a read. */
export const SESSION_READ_INTERVAL_MS = 3 * 60 * 60 * 1000;

type SessionKeepAliveProps = {
  /** Who this page was drawn for. */
  readonly memberId: string;
  readonly role: StaffRole;
};

const NOTICE = { id: 'session-change', duration: Infinity };

/** Tells whoever stayed on a page without its session what to do, until that is put right. */
const useSessionNotice = () => {
  const { t } = useTranslation();
  const { subscribe, read, readOnServer } = sessionChange;
  const change = useSyncExternalStore(subscribe, read, readOnServer);
  useEffect(() => {
    if (change === undefined) toast.dismiss(NOTICE.id);
    else toast.error(t(`dashboard.account.${change.kind}`), NOTICE);
  }, [change, t]);
  useEffect(
    () => () => {
      settleSession();
      toast.dismiss(NOTICE.id);
    },
    [],
  );
};

/**
 * Reads the session from the browser on load, each time the member comes back to the tab, and when
 * they open another page, at most once in the interval. Server renders read it without moving its
 * end (they cannot pass a new cookie on), so these reads keep an active member signed in, also in a
 * tab that stays open for days: the refreshed cookie comes back through the dashboard to the
 * browser. A session that ended in the meantime goes to sign-in. When another tab signed in as
 * someone else, or the member's role changed, the page loads again: this one still holds the first
 * member's controls and data, while its writes would go out as the second. Whoever
 * stays for unsaved text is asked once (`leaveForSession`).
 */
export const SessionKeepAlive = ({ memberId, role }: SessionKeepAliveProps) => {
  const auth = useStaffAuth();
  const pathname = usePathname();
  const lastRead = useRef<number>(undefined);
  const isReading = useRef(false);
  const read = useCallback(() => {
    if (isReading.current) return;
    isReading.current = true;
    auth
      .getSession()
      .then(
        (session) => {
          lastRead.current = Date.now();
          if (session === null) {
            leaveForSignIn();
            return;
          }
          const { id, role: roleNow } = session.staff;
          if (id === memberId && roleNow === role) settleSession();
          else leaveForSession(`${id} ${roleNow}`, 'changed', reloadPage);
        },
        // Not counted as read, so the next focus or page tries again.
        reportError,
      )
      .finally(() => {
        isReading.current = false;
      });
  }, [auth, memberId, role]);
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
  useSessionNotice();
  return null;
};
