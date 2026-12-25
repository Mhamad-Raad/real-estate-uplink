import { toLatinDigits } from '@uplink/i18n';
import { z } from 'zod';

/** Messages are keys under `dashboardAuth.errors`, so the screen shows them in its language. */
export const passwordFormSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'emailInvalid' }).max(254, 'emailInvalid')),
  password: z.string().min(1, 'passwordMissing').max(1024, 'passwordMissing'),
});

export const CODE_LENGTH = 6;

export const codeFormSchema = z.object({
  code: z.string().regex(new RegExp(`^\\d{${String(CODE_LENGTH)}}$`), 'codeInvalid'),
});

export type PasswordForm = z.infer<typeof passwordFormSchema>;
export type CodeForm = z.infer<typeof codeFormSchema>;

/**
 * What the code field keeps from a key press or a paste: Arabic-Indic and Persian digits become
 * 0–9, everything that is not a digit goes (spaces, dashes), and it stops at six digits.
 */
export const cleanCode = (typed: string) =>
  toLatinDigits(typed).replace(/\D/g, '').slice(0, CODE_LENGTH);

const FIELD_ERRORS = ['emailInvalid', 'passwordMissing', 'codeInvalid'] as const;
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
