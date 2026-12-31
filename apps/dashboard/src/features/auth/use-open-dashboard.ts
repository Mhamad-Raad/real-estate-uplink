'use client';

import type { StaffSession } from '@uplink/contracts';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { loadPage } from '@/lib/load-page';
import { pageAfterSignIn } from '@/lib/sign-in-path';

/**
 * Opens what comes after a full sign-in. The dashboard is loaded afresh, so nothing the last member
 * had open is left for this one; two-factor setup is still a step of sign-in and ends the same way.
 */
export const useOpenDashboard = (returnTo: Route | undefined) => {
  const router = useRouter();
  return (session: StaffSession) => {
    const page = pageAfterSignIn(session, returnTo);
    if (session.twoFactorSetupRequired) router.push(page);
    else loadPage(page);
  };
};
