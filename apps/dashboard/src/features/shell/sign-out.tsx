'use client';

import { isUplinkApiError } from '@uplink/api-client';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStaffAuth } from '@/lib/staff-auth';
import { MenuItem, toast } from '@/ui';

/**
 * Ends the session, then loads the sign-in page afresh, so nothing of the signed-in member stays
 * in memory (cached answers, open forms).
 */
export const SignOutItem = () => {
  const { t } = useTranslation();
  const auth = useStaffAuth();
  const [isLeaving, setIsLeaving] = useState(false);
  const signOut = async () => {
    setIsLeaving(true);
    try {
      await auth.signOut();
    } catch (error) {
      // Already signed out is what was asked for.
      if (!isUplinkApiError(error) || error.code !== 'UNAUTHENTICATED') {
        setIsLeaving(false);
        toast.error(t('dashboard.account.signOutFailed'));
        return;
      }
    }
    window.location.replace('/login');
  };
  return (
    <MenuItem disabled={isLeaving} onSelect={() => void signOut()}>
      <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
      {t('dashboard.account.signOut')}
    </MenuItem>
  );
};
