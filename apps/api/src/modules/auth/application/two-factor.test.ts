import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth, staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { ForbiddenError, RateLimitedError } from '../../../shared/kernel/errors.ts';
import { TwoFactorAlreadyEnabledError, TwoFactorInvalidError } from '../domain/auth-errors.ts';

const cookies = { header: 'uplink.session_token=abc' };
const context = { actor: { id: 'staff-1', role: 'agent' as const }, ip: null, requestId: 'r-1' };

describe('two-factor', () => {
  it('owners and admins cannot turn it off', async () => {
    const { useCases } = inMemoryAuth(fakeGateway().gateway);
    const admin = staffAccount({ role: 'admin', twoFactorEnabled: true });
    await expect(useCases.disableTwoFactor(cookies, context, admin, 'pw')).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('cannot start again once it is on', async () => {
    const { useCases } = inMemoryAuth(fakeGateway().gateway);
    const on = staffAccount({ twoFactorEnabled: true });
    await expect(useCases.startTwoFactor(cookies, on, 'pw')).rejects.toThrow(
      TwoFactorAlreadyEnabledError,
    );
  });

  it('limits wrong setup codes per member', async () => {
    const { gateway } = fakeGateway();
    const { useCases } = inMemoryAuth({
      ...gateway,
      confirmTwoFactor: () => Promise.resolve({ kind: 'invalid' }),
    });
    const answers: string[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const error: unknown = await useCases
        .confirmTwoFactor(cookies, context, '000000')
        .catch((caught: unknown) => caught);
      answers.push(error instanceof Error ? error.name : 'none');
    }
    expect(answers.slice(0, 9).every((name) => name === TwoFactorInvalidError.name)).toBe(true);
    expect(answers.slice(9)).toEqual([RateLimitedError.name, RateLimitedError.name]);
  });
});
