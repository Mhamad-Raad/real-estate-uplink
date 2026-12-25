import { describe, expect, it } from 'vitest';
import {
  backupFormSchema,
  cleanBackupCode,
  cleanCode,
  codeFormSchema,
  fieldErrorKey,
  newPasswordFormSchema,
  PASSWORD_LIMITS,
  passwordFormSchema,
} from './sign-in-forms';

const messagesOf = (result: { error?: { issues: { message: string }[] } | undefined }) =>
  result.error?.issues.map(({ message }) => message);

describe('sign-in forms', () => {
  it('turns Arabic-Indic and Persian digits into a six-digit code', () => {
    expect(cleanCode('١٢٣ ٤٥٦')).toBe('123456');
    expect(cleanCode('۱۲۳-۴۵۶')).toBe('123456');
    expect(cleanCode('12345678')).toBe('123456');
    expect(cleanCode('abc')).toBe('');
  });

  it('accepts only six digits', () => {
    expect(codeFormSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(messagesOf(codeFormSchema.safeParse({ code: '12345' }))).toEqual(['codeInvalid']);
  });

  it('names the field errors with word keys', () => {
    const result = passwordFormSchema.safeParse({ email: 'not an email', password: '' });
    expect(
      result.error?.issues.map(({ message }) => fieldErrorKey(message, 'emailInvalid')),
    ).toEqual(['emailInvalid', 'passwordMissing']);
    expect(fieldErrorKey(undefined, 'codeInvalid')).toBeUndefined();
    expect(fieldErrorKey('Invalid input', 'passwordMissing')).toBe('passwordMissing');
  });

  it('refuses a password longer than the API takes', () => {
    const withLength = (length: number) =>
      passwordFormSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(length) });
    expect(withLength(PASSWORD_LIMITS.max).success).toBe(true);
    expect(messagesOf(withLength(PASSWORD_LIMITS.max + 1))).toEqual(['passwordLong']);
  });

  it('trims the email', () => {
    expect(passwordFormSchema.parse({ email: ' a@b.co ', password: 'x' }).email).toBe('a@b.co');
  });

  it('takes a backup code as shown, with Latin digits and no spaces', () => {
    expect(cleanBackupCode(' SAMPL-٠٠٠٠١ ')).toBe('SAMPL-00001');
    expect(backupFormSchema.parse({ code: 'SAMPL-00001' }).code).toBe('SAMPL-00001');
    expect(messagesOf(backupFormSchema.safeParse({ code: '123456' }))).toEqual(['backupInvalid']);
  });

  it('wants a long enough new password, typed the same twice', () => {
    const long = 'a long pass phrase';
    expect(newPasswordFormSchema.safeParse({ password: long, repeat: long }).success).toBe(true);
    expect(
      messagesOf(newPasswordFormSchema.safeParse({ password: 'short', repeat: 'short' })),
    ).toEqual(['passwordShort']);
    expect(
      messagesOf(newPasswordFormSchema.safeParse({ password: 'x'.repeat(129), repeat: '' })),
    ).toContain('passwordLong');
    const differ = newPasswordFormSchema.safeParse({ password: long, repeat: `${long}!` });
    expect(differ.error?.issues.map(({ path, message }) => [path, message])).toEqual([
      [['repeat'], 'passwordsDiffer'],
    ]);
  });
});
