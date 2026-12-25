import { backupCodeSchema, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@uplink/contracts';
import { toLatinDigits } from '@uplink/i18n';
import { z } from 'zod';

/** Messages are keys under `dashboardAuth.errors`, so the screen shows them in its language. */
export const passwordFormSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'emailInvalid' }).max(254, 'emailInvalid')),
  password: z.string().min(1, 'passwordMissing').max(PASSWORD_MAX_LENGTH, 'passwordLong'),
});

export const CODE_LENGTH = 6;

export const codeFormSchema = z.object({
  code: z.string().regex(new RegExp(`^\\d{${String(CODE_LENGTH)}}$`), 'codeInvalid'),
});

export const backupFormSchema = z.object({
  code: z
    .string()
    .trim()
    .refine((code) => backupCodeSchema.safeParse(code).success, 'backupInvalid'),
});

export const emailFormSchema = passwordFormSchema.pick({ email: true });
export const confirmPasswordFormSchema = passwordFormSchema.pick({ password: true });

/** Words in the error messages that need a number. */
export const PASSWORD_LIMITS = { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH } as const;

export const newPasswordFormSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, 'passwordShort')
      .max(PASSWORD_MAX_LENGTH, 'passwordLong'),
    repeat: z.string(),
  })
  .refine(({ password, repeat }) => password === repeat, {
    path: ['repeat'],
    error: 'passwordsDiffer',
  });

export type PasswordForm = z.infer<typeof passwordFormSchema>;
export type CodeForm = z.infer<typeof codeFormSchema>;
export type BackupForm = z.infer<typeof backupFormSchema>;
export type EmailForm = z.infer<typeof emailFormSchema>;
export type ConfirmPasswordForm = z.infer<typeof confirmPasswordFormSchema>;
export type NewPasswordForm = z.infer<typeof newPasswordFormSchema>;

/** What the backup code field keeps: Arabic-Indic and Persian digits become 0–9, spaces go. */
export const cleanBackupCode = (typed: string) => toLatinDigits(typed).replace(/\s/g, '');

/**
 * What the code field keeps from a key press or a paste: Arabic-Indic and Persian digits become
 * 0–9, everything that is not a digit goes (spaces, dashes), and it stops at six digits.
 */
export const cleanCode = (typed: string) =>
  toLatinDigits(typed).replace(/\D/g, '').slice(0, CODE_LENGTH);

const FIELD_ERRORS = [
  'emailInvalid',
  'passwordMissing',
  'codeInvalid',
  'backupInvalid',
  'passwordShort',
  'passwordLong',
  'passwordsDiffer',
] as const;
export type FieldErrorKey = (typeof FIELD_ERRORS)[number];

/**
 * The word key for a field's error message, or undefined when the field is fine. A message the
 * schema did not name (a value of the wrong type) gets the field's own general word.
 */
export const fieldErrorKey = (
  message: string | undefined,
  fallback: FieldErrorKey,
): FieldErrorKey | undefined =>
  message === undefined ? undefined : (FIELD_ERRORS.find((key) => key === message) ?? fallback);
