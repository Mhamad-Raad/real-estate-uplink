import type {
  BackupCodesRequest,
  BackupCodesResponse,
  ChangePasswordRequest,
  PasswordResetConfirm,
  PasswordResetRequest,
  SignInRequest,
  SignInResponse,
  SignedInResponse,
  StaffSession,
  TwoFactorConfirmRequest,
  TwoFactorReplaceRequest,
  TwoFactorReplaceResponse,
  TwoFactorSetupResponse,
  TwoFactorVerifyRequest,
} from '@uplink/contracts';
import type { CallOptions } from './port.ts';

/**
 * Staff sign-in, under `/v1/staff/auth`: `httpStaffAuth` (`./http`) and `createSampleStaffAuth`
 * (`./sample`), both checked by `describeStaffAuthContract` (`./testing`). The session and the
 * code step live in httpOnly cookies,
 * so no call takes or returns a token. Errors carry `triesLeft` (wrong password or code),
 * `retryAfterSeconds` (paused; `SIGN_IN_LOCKED` means only a password reset helps) and `reason`
 * (an expired code step) in their details. The API also sets a known-device cookie after a full
 * sign-in, so a stranger's wrong passwords for the same email do not pause this browser.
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
  newBackupCodes(request: BackupCodesRequest, options?: CallOptions): Promise<BackupCodesResponse>;
  /** A new phone: the old app keeps working until the new one's code is confirmed. */
  startReplaceTwoFactor(
    request: TwoFactorReplaceRequest,
    options?: CallOptions,
  ): Promise<TwoFactorReplaceResponse>;
  confirmReplaceTwoFactor(request: TwoFactorConfirmRequest, options?: CallOptions): Promise<void>;
  changePassword(request: ChangePasswordRequest, options?: CallOptions): Promise<void>;
  requestPasswordReset(request: PasswordResetRequest, options?: CallOptions): Promise<void>;
  resetPassword(request: PasswordResetConfirm, options?: CallOptions): Promise<void>;
};
