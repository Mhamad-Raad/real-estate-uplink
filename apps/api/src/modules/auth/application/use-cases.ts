import type {
  createChangePassword,
  createConfirmPasswordReset,
  createRequestPasswordReset,
} from './passwords.ts';
import type { createSignIn, createVerifyTwoFactor } from './sign-in.ts';
import type { createResolveSession, createSignOut } from './staff-session.ts';
import type { createBootstrapOwner, createInviteStaff, createUpdateStaff } from './team.ts';
import type {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from './two-factor.ts';

/** Every auth use case, built once in the composition root and handed to the routes. */
export type AuthUseCases = {
  readonly signIn: ReturnType<typeof createSignIn>;
  readonly verifyTwoFactor: ReturnType<typeof createVerifyTwoFactor>;
  readonly resolveSession: ReturnType<typeof createResolveSession>;
  readonly signOut: ReturnType<typeof createSignOut>;
  readonly startTwoFactor: ReturnType<typeof createStartTwoFactor>;
  readonly confirmTwoFactor: ReturnType<typeof createConfirmTwoFactor>;
  readonly disableTwoFactor: ReturnType<typeof createDisableTwoFactor>;
  readonly changePassword: ReturnType<typeof createChangePassword>;
  readonly requestPasswordReset: ReturnType<typeof createRequestPasswordReset>;
  readonly confirmPasswordReset: ReturnType<typeof createConfirmPasswordReset>;
  readonly inviteStaff: ReturnType<typeof createInviteStaff>;
  readonly updateStaff: ReturnType<typeof createUpdateStaff>;
};

export type BootstrapOwner = ReturnType<typeof createBootstrapOwner>;
