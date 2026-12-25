import type { StaffMember, StaffRole, UpdateStaffRequest } from '@uplink/contracts';

/** Owners and admins must use two-step sign-in (PLAN §7). */
export const needsTwoStep = (member: Pick<StaffMember, 'role' | 'hasTotp' | 'isActive'>) =>
  member.isActive && (member.role === 'owner' || member.role === 'admin') && !member.hasTotp;

/**
 * Whether the team still has an active owner after this change, so no one locks the team out of
 * its own settings. The API holds the same rule.
 */
export const keepsAnOwner = (
  team: readonly StaffMember[],
  id: string,
  change: Pick<UpdateStaffRequest, 'role' | 'isActive'>,
) =>
  team.some((member) =>
    member.id === id
      ? change.role === 'owner' && change.isActive
      : member.role === 'owner' && member.isActive,
  );

export const memberUpdate = (
  member: StaffMember,
  change: { readonly role?: StaffRole; readonly isActive?: boolean },
): UpdateStaffRequest => ({
  version: member.version,
  role: change.role ?? member.role,
  isActive: change.isActive ?? member.isActive,
});

/** The same address typed with other capitals or spaces is the same person. */
export const isTaken = (team: readonly StaffMember[], email: string) => {
  const wanted = email.trim().toLowerCase();
  return team.some((member) => member.email.toLowerCase() === wanted);
};
