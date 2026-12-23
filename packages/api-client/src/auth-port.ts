import type {
  ChangePasswordRequest,
  PasswordResetConfirm,
  PasswordResetRequest,
  SignInRequest,
  SignInResponse,
  SignedInResponse,
  StaffSession,
  TwoFactorConfirmRequest,
  TwoFactorSetupResponse,
  TwoFactorVerifyRequest,
} from '@uplink/contracts';
import type { CallOptions } from './port.ts';

/**
 * Staff sign-in, under `/v1/staff/auth`. The session and the code step live in httpOnly cookies,
 * so no call takes or returns a token. Errors carry `triesLeft` (wrong password or code),
 * `retryAfterSeconds` (locked) and `reason` (an expired code step) in their details.
 */
export type StaffAuthApi = {
  signIn(request: SignInRequest, options?: CallOptions): Promise<SignInResponse>;
  verifyTwoFactor(
    request: TwoFactorVerifyRequest,
    options?: CallOptions,
  ): Promise<SignedInResponse>;
  signOut(options?: CallOptions): Promise<void>;
  /** Null when nobody is signed in. */
  getSession(options?: CallOptions): Promise<StaffSession | null>;
  startTwoFactor(password: string, options?: CallOptions): Promise<TwoFactorSetupResponse>;
  confirmTwoFactor(
    request: TwoFactorConfirmRequest,
    options?: CallOptions,
  ): Promise<SignedInResponse>;
  disableTwoFactor(password: string, options?: CallOptions): Promise<void>;
  changePassword(request: ChangePasswordRequest, options?: CallOptions): Promise<void>;
  requestPasswordReset(request: PasswordResetRequest, options?: CallOptions): Promise<void>;
  resetPassword(request: PasswordResetConfirm, options?: CallOptions): Promise<void>;
};
