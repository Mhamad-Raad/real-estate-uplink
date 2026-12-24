import type { createRequestPasswordReset } from './password-reset-request.ts';
import type { createChangePassword, createConfirmPasswordReset } from './passwords.ts';
import type { createCarriesKnownDevice, createSignIn } from './sign-in.ts';
import type { createResolveSession, createSignOut } from './staff-session.ts';
import type {
  createBootstrapOwner,
  createInviteStaff,
  createSendInvite,
  createSendPasswordLink,
  createUpdateStaff,
} from './team.ts';
import type {
  createConfirmReplaceTwoFactor,
  createNewBackupCodes,
  createStartReplaceTwoFactor,
} from './two-factor-recovery.ts';
import type { createVerifyTwoFactor } from './two-factor-sign-in.ts';
import type {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from './two-factor.ts';

/** Every auth use case, built once in the composition root and handed to the routes. */
export type AuthUseCases = {
  readonly signIn: ReturnType<typeof createSignIn>;
  readonly carriesKnownDevice: ReturnType<typeof createCarriesKnownDevice>;
  readonly verifyTwoFactor: ReturnType<typeof createVerifyTwoFactor>;
  readonly resolveSession: ReturnType<typeof createResolveSession>;
  readonly signOut: ReturnType<typeof createSignOut>;
  readonly startTwoFactor: ReturnType<typeof createStartTwoFactor>;
  readonly confirmTwoFactor: ReturnType<typeof createConfirmTwoFactor>;
  readonly disableTwoFactor: ReturnType<typeof createDisableTwoFactor>;
  readonly newBackupCodes: ReturnType<typeof createNewBackupCodes>;
  readonly startReplaceTwoFactor: ReturnType<typeof createStartReplaceTwoFactor>;
  readonly confirmReplaceTwoFactor: ReturnType<typeof createConfirmReplaceTwoFactor>;
  readonly changePassword: ReturnType<typeof createChangePassword>;
  readonly requestPasswordReset: ReturnType<typeof createRequestPasswordReset>;
  readonly confirmPasswordReset: ReturnType<typeof createConfirmPasswordReset>;
  readonly inviteStaff: ReturnType<typeof createInviteStaff>;
  readonly updateStaff: ReturnType<typeof createUpdateStaff>;
  readonly sendPasswordLink: ReturnType<typeof createSendPasswordLink>;
};

/** For the first-owner script only. */
export type OwnerBootstrap = {
  readonly bootstrapOwner: ReturnType<typeof createBootstrapOwner>;
  readonly sendInvite: ReturnType<typeof createSendInvite>;
};
