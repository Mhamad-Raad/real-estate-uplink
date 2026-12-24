import { needsTwoFactorSetup } from '../domain/two-factor-policy.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import type { SessionInfo } from './ports.ts';

/** A signed-in member and their session, as the session presenter shows them. */
export type SignedInSession = {
  readonly staff: StaffAccount;
  readonly session: SessionInfo;
  readonly twoFactorSetupRequired: boolean;
};

export const signedInSession = (staff: StaffAccount, session: SessionInfo): SignedInSession => ({
  staff,
  session,
  twoFactorSetupRequired: needsTwoFactorSetup(staff),
});
