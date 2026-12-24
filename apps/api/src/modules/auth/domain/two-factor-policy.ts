import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';

// PLAN §7: Owner and Admin must use TOTP. Others may turn it on.
const MUST_USE_TWO_FACTOR: ReadonlySet<StaffRole> = new Set(['owner', 'admin']);

export const mustUseTwoFactor = (role: StaffRole) => MUST_USE_TWO_FACTOR.has(role);

/**
 * Whether a signed-in member must set up two-factor before doing anything else. Until then their
 * session only reaches the setup, their own session and sign-out.
 */
export const needsTwoFactorSetup = (staff: {
  readonly role: StaffRole;
  readonly twoFactorEnabled: boolean;
}) => mustUseTwoFactor(staff.role) && !staff.twoFactorEnabled;
