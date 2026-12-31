'use client';

import { isUplinkApiError } from '@uplink/api-client';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadPage } from '@/lib/load-page';
import { setSigningOut } from '@/lib/signing-out';
import { useStaffAuth } from '@/lib/staff-auth';
import { askToLeave, dropLeaveGuards } from '@/lib/use-leave-guard';
import { MenuItem, toast } from '@/ui';

/** Ends the session, then loads the sign-in page afresh. */
export const SignOutItem = () => {
  const { t } = useTranslation();
  const auth = useStaffAuth();
  const [isLeaving, setIsLeaving] = useState(false);
  const signOut = async () => {
    // Before the session ends: whoever stays must still be able to save.
    if (!askToLeave()) return;
    setSigningOut(true);
    setIsLeaving(true);
    try {
      await auth.signOut();
    } catch (error) {
      // Already signed out is what was asked for.
      if (!isUplinkApiError(error) || error.code !== 'UNAUTHENTICATED') {
        setSigningOut(false);
        setIsLeaving(false);
        toast.error(t('dashboard.account.signOutFailed'));
        return;
      }
    }
    dropLeaveGuards();
    loadPage('/login');
  };
  return (
    <MenuItem disabled={isLeaving} onSelect={() => void signOut()}>
      <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
      {t('dashboard.account.signOut')}
    </MenuItem>
  );
};
