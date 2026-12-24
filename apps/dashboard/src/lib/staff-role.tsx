'use client';

import type { StaffRole } from '@uplink/contracts';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';

/** What the dashboard shows or hides by role (PLAN §7). The API checks the same rules itself. */
export type StaffAction =
  | 'editHouses'
  | 'publish'
  | 'buildTours'
  | 'handleInbox'
  | 'editHome'
  | 'editAreasAndSettings'
  | 'manageTeam';

const ALLOWED: Readonly<Record<StaffAction, readonly StaffRole[]>> = {
  editHouses: ['owner', 'admin', 'agent'],
  publish: ['owner', 'admin'],
  buildTours: ['owner', 'admin', 'agent', 'photographer'],
  handleInbox: ['owner', 'admin', 'agent'],
  editHome: ['owner', 'admin'],
  editAreasAndSettings: ['owner', 'admin'],
  manageTeam: ['owner'],
};

export const roleCan = (role: StaffRole, action: StaffAction) => ALLOWED[action].includes(role);

type StaffRoleValue = {
  readonly role: StaffRole;
  readonly setRole: (role: StaffRole) => void;
};

const StaffRoleContext = createContext<StaffRoleValue | null>(null);

/**
 * The role the dashboard acts as. Until sign-in exists it is a switch in the account menu, so every
 * role's view can be checked; then it comes from the session.
 */
export const StaffRoleProvider = ({ children }: { readonly children: ReactNode }) => {
  const [role, setRole] = useState<StaffRole>('owner');
  const value = useMemo(() => ({ role, setRole }), [role]);
  return <StaffRoleContext value={value}>{children}</StaffRoleContext>;
};

export const useStaffRole = (): StaffRoleValue => {
  const value = use(StaffRoleContext);
  if (!value) throw new Error('useStaffRole needs a StaffRoleProvider above it.');
  return value;
};

/** Whether the current role may do this. Hides controls only; the API refuses on its own. */
export const useCan = (action: StaffAction) => roleCan(useStaffRole().role, action);
