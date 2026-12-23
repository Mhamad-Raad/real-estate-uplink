import { z } from 'zod';
import { staffRoleSchema } from './shared/enums.ts';
import { idSchema, instantSchema } from './shared/ids.ts';
import { lineSchema, localeSchema } from './shared/text.ts';

/** Staff passwords: long enough to resist guessing, short enough that hashing stays cheap. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const staffEmailSchema = z.email().max(254);

/** A password as typed. Spaces count: they are part of the password. */
export const passwordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);

/** A new password, checked for length only (long passphrases beat character rules). */
export const newPasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const signInRequestSchema = z.strictObject({
  email: staffEmailSchema,
  password: passwordSchema,
});

/** A six-digit code from an authenticator app. */
export const totpCodeSchema = z.string().regex(/^\d{6}$/);

/** A one-time backup code, as shown when two-factor was turned on (`ABCDE-12345`). */
export const backupCodeSchema = z.string().regex(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/);

export const twoFactorVerifyRequestSchema = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal('totp'), code: totpCodeSchema }),
  z.strictObject({ method: z.literal('backup'), code: backupCodeSchema }),
]);

/** The signed-in staff member, as the dashboard shows them in its header. */
export const signedInStaffSchema = z.strictObject({
  id: idSchema,
  name: lineSchema(100),
  email: staffEmailSchema,
  role: staffRoleSchema,
  locale: localeSchema,
  hasTotp: z.boolean(),
});

export const staffSessionSchema = z.strictObject({
  staff: signedInStaffSchema,
  /**
   * Owners and admins must turn on two-factor sign-in. Until they do, only the two-factor setup,
   * this session and signing out work.
   */
  twoFactorSetupRequired: z.boolean(),
  /** When the session ends if it is not used (it moves forward with use, up to the maximum). */
  expiresAt: instantSchema,
});

/** After the password: either signed in, or the authenticator code is needed next. */
export const signInResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('signedIn'), session: staffSessionSchema }),
  z.strictObject({ status: z.literal('twoFactorRequired') }),
]);

export const signedInResponseSchema = z.strictObject({ session: staffSessionSchema });

/** Turning on two-factor, and turning it off, both need the password again. */
export const passwordConfirmationSchema = z.strictObject({ password: passwordSchema });

export const twoFactorSetupResponseSchema = z.strictObject({
  /** `otpauth://` link for the QR code. */
  totpUri: z.string().max(500),
  /** The same secret, for typing into the app by hand. */
  manualKey: z.string().max(128),
  /** Shown once; each works once. They are never shown again. */
  backupCodes: z.array(backupCodeSchema).min(1).max(20),
});

export const twoFactorConfirmRequestSchema = z.strictObject({ code: totpCodeSchema });

/** New backup codes need both the password and a code from the app. */
export const backupCodesRequestSchema = z.strictObject({
  password: passwordSchema,
  code: totpCodeSchema,
});

/** Shown once; the old codes stop working. */
export const backupCodesResponseSchema = z.strictObject({
  backupCodes: z.array(backupCodeSchema).min(1).max(20),
});

/**
 * A new app secret for a member whose two-factor is on (a new phone). It needs the password and
 * a current code: one from the old app, or a backup code when the old phone is gone. The old one keeps working
 * until a code from the new one is confirmed.
 */
export const twoFactorReplaceRequestSchema = z.discriminatedUnion('method', [
  z.strictObject({ password: passwordSchema, method: z.literal('totp'), code: totpCodeSchema }),
  z.strictObject({ password: passwordSchema, method: z.literal('backup'), code: backupCodeSchema }),
]);

export const twoFactorReplaceResponseSchema = z.strictObject({
  totpUri: z.string().max(500),
  manualKey: z.string().max(128),
});

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: newPasswordSchema,
});

export const passwordResetRequestSchema = z.strictObject({ email: staffEmailSchema });

/** The token from the email link. */
export const passwordResetTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);

export const passwordResetConfirmSchema = z.strictObject({
  token: passwordResetTokenSchema,
  newPassword: newPasswordSchema,
});

/** An answer that only says the request was taken. */
export const acceptedResponseSchema = z.strictObject({ accepted: z.literal(true) });

export type SignInRequest = z.infer<typeof signInRequestSchema>;
export type TwoFactorVerifyRequest = z.infer<typeof twoFactorVerifyRequestSchema>;
export type SignedInStaff = z.infer<typeof signedInStaffSchema>;
export type StaffSession = z.infer<typeof staffSessionSchema>;
export type SignInResponse = z.infer<typeof signInResponseSchema>;
export type SignedInResponse = z.infer<typeof signedInResponseSchema>;
export type PasswordConfirmation = z.infer<typeof passwordConfirmationSchema>;
export type TwoFactorSetupResponse = z.infer<typeof twoFactorSetupResponseSchema>;
export type TwoFactorConfirmRequest = z.infer<typeof twoFactorConfirmRequestSchema>;
export type BackupCodesRequest = z.infer<typeof backupCodesRequestSchema>;
export type BackupCodesResponse = z.infer<typeof backupCodesResponseSchema>;
export type TwoFactorReplaceRequest = z.infer<typeof twoFactorReplaceRequestSchema>;
export type TwoFactorReplaceResponse = z.infer<typeof twoFactorReplaceResponseSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirm = z.infer<typeof passwordResetConfirmSchema>;
export type AcceptedResponse = z.infer<typeof acceptedResponseSchema>;
