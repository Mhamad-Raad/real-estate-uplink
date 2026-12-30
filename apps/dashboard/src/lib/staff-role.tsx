'use client';

import type { SignedInStaff, StaffRole } from '@uplink/contracts';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';

/** What the dashboard shows or hides by role (PLAN §7). The API checks the same rules itself. */
export type StaffAction =
  | 'editHouses'
  | 'sendPhotos'
  | 'publish'
  | 'buildTours'
  | 'handleInbox'
  | 'editHome'
  | 'editAreasAndSettings'
  | 'manageTeam';

const ALLOWED: Readonly<Record<StaffAction, readonly StaffRole[]>> = {
  editHouses: ['owner', 'admin', 'agent'],
  sendPhotos: ['owner', 'admin', 'agent', 'photographer'],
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
  /** Who is signed in; undefined on sample data, which has no sign-in. */
  readonly staff: SignedInStaff | undefined;
  /** Only on sample data, so every role's view can be checked; a signed-in role is fixed. */
  readonly setRole: ((role: StaffRole) => void) | undefined;
};

const StaffRoleContext = createContext<StaffRoleValue | null>(null);

/** The role the dashboard acts as: the signed-in member's, or on sample data a choice in the menu. */
export const StaffRoleProvider = ({
  staff,
  children,
}: {
  readonly staff: SignedInStaff | undefined;
  readonly children: ReactNode;
}) => {
  const [chosen, setChosen] = useState<StaffRole>('owner');
  const value = useMemo(
    () =>
      staff === undefined
        ? { role: chosen, staff, setRole: setChosen }
        : { role: staff.role, staff, setRole: undefined },
    [staff, chosen],
  );
  return <StaffRoleContext value={value}>{children}</StaffRoleContext>;
};

export const useStaffRole = (): StaffRoleValue => {
  const value = use(StaffRoleContext);
  if (!value) throw new Error('useStaffRole needs a StaffRoleProvider above it.');
  return value;
};

/** Whether the current role may do this. Hides controls only; the API refuses on its own. */
export const useCan = (action: StaffAction) => roleCan(useStaffRole().role, action);
