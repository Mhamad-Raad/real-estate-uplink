import { describe, expect, it } from 'vitest';
import { cleanCode, codeFormSchema, fieldErrorKey, passwordFormSchema } from './sign-in-forms';
import { endsTheCodeStep, minutesUntil } from './sign-in-problems';

describe('sign-in forms', () => {
  it('turns Arabic-Indic and Persian digits into a six-digit code', () => {
    expect(cleanCode('١٢٣ ٤٥٦')).toBe('123456');
    expect(cleanCode('۱۲۳-۴۵۶')).toBe('123456');
    expect(cleanCode('12345678')).toBe('123456');
    expect(cleanCode('abc')).toBe('');
  });

  it('accepts only six digits', () => {
    expect(codeFormSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(codeFormSchema.safeParse({ code: '12345' }).error?.issues[0]?.message).toBe(
      'codeInvalid',
    );
  });

  it('names the field errors with word keys', () => {
    const result = passwordFormSchema.safeParse({ email: 'not an email', password: '' });
    expect(
      result.error?.issues.map(({ message }) => fieldErrorKey(message, 'emailInvalid')),
    ).toEqual(['emailInvalid', 'passwordMissing']);
    expect(fieldErrorKey(undefined, 'codeInvalid')).toBeUndefined();
    expect(fieldErrorKey('Invalid input', 'passwordMissing')).toBe('passwordMissing');
  });

  it('trims the email', () => {
    expect(passwordFormSchema.parse({ email: ' a@b.co ', password: 'x' }).email).toBe('a@b.co');
  });

  it('never says a lock ends in zero minutes', () => {
    const now = new Date('2026-12-23T09:00:00.000Z');
    expect(minutesUntil(new Date(now.getTime() + 61_000), now)).toBe(2);
    expect(minutesUntil(new Date(now.getTime() - 1_000), now)).toBe(1);
  });

  it('ends the code step only when it cannot go on', () => {
    expect(endsTheCodeStep({ kind: 'too_many_tries' })).toBe(true);
    expect(endsTheCodeStep({ kind: 'expired' })).toBe(true);
    expect(endsTheCodeStep({ kind: 'wrong_code', triesLeft: 2 })).toBe(false);
    expect(endsTheCodeStep({ kind: 'failed' })).toBe(false);
  });
});
