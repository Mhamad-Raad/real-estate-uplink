import type { StaffMember, StaffSession } from '@uplink/contracts';
import type { SignedInSession } from '../../application/signed-in-session.ts';
import { sessionEndsAt } from '../../domain/session-policy.ts';
import type { StaffAccount } from '../../domain/staff-account.ts';

/** The signed-in member's own view of themselves and their session. */
export const presentSession = ({ staff, session, twoFactorSetupRequired }: SignedInSession) =>
  ({
    staff: {
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      locale: staff.locale,
      hasTotp: staff.twoFactorEnabled,
    },
    twoFactorSetupRequired,
    expiresAt: sessionEndsAt(session.signedInAt, session.expiresAt).toISOString(),
  }) satisfies StaffSession;

/** A member as the Team screen shows them (owner only). */
export const presentStaffMember = (staff: StaffAccount) =>
  ({
    id: staff.id,
    name: staff.name,
    email: staff.email,
    role: staff.role,
    isActive: staff.isActive,
    hasTotp: staff.twoFactorEnabled,
    lastActiveAt: null,
    version: staff.version,
    createdAt: staff.createdAt.toISOString(),
    isSample: staff.isSample,
  }) satisfies StaffMember;
