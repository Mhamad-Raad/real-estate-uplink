'use client';

import type { StaffAuthApi } from '@uplink/api-client';
import { createContext, type ReactNode, use } from 'react';

const StaffAuthContext = createContext<StaffAuthApi | null>(null);

/** Staff sign-in for the sign-in pages and the account menu: the API, or the sample. */
export const StaffAuthProvider = ({
  auth,
  children,
}: {
  readonly auth: StaffAuthApi;
  readonly children: ReactNode;
}) => <StaffAuthContext value={auth}>{children}</StaffAuthContext>;

export const useStaffAuth = (): StaffAuthApi => {
  const auth = use(StaffAuthContext);
  if (!auth) throw new Error('useStaffAuth needs a StaffAuthProvider above it.');
  return auth;
};
