import { describe, expect, it } from 'vitest';
import type { StaffAuthApi } from '../auth-port.ts';
import { expectFailure } from './expect-error.ts';

export type AuthContractMember = {
  readonly email: string;
  readonly password: string;
  /** A code the member's app shows now, not used before. */
  readonly nextCode: () => string;
};

/** Each test gets a signed-out browser of its own and a member with two-factor on. */
export type AuthContractSetup = () => Promise<{
  readonly auth: StaffAuthApi;
  readonly member: AuthContractMember;
}>;

const WRONG_CODE = '000000';
const UNKNOWN_TOKEN = 'contract-token-that-was-never-sent-000000';

const signsInWithACode = async (setup: AuthContractSetup) => {
  const { auth, member } = await setup();
  expect(await auth.getSession()).toBeNull();
  const { email, password } = member;
  expect(await auth.signIn({ email, password })).toEqual({ status: 'twoFactorRequired' });
  const wrong = auth.verifyTwoFactor({ method: 'totp', code: WRONG_CODE });
  const error = await expectFailure(wrong, 'TWO_FACTOR_INVALID');
  expect(error.details?.triesLeft).toEqual(expect.any(Number));
  const { session } = await auth.verifyTwoFactor({ method: 'totp', code: member.nextCode() });
  expect(session.staff).toMatchObject({ email, hasTotp: true });
  expect((await auth.getSession())?.staff.email).toBe(email);
  await auth.signOut();
  expect(await auth.getSession()).toBeNull();
};

const refusesAWrongPassword = async (setup: AuthContractSetup) => {
  const { auth, member } = await setup();
  const wrong = auth.signIn({ email: member.email, password: `${member.password}-wrong` });
  const error = await expectFailure(wrong, 'INVALID_CREDENTIALS');
  expect(error.details?.triesLeft).toEqual(expect.any(Number));
  expect(await auth.getSession()).toBeNull();
};

const needsThePasswordStepFirst = async (setup: AuthContractSetup) => {
  const { auth, member } = await setup();
  const code = auth.verifyTwoFactor({ method: 'totp', code: member.nextCode() });
  await expectFailure(code, 'TWO_FACTOR_CHALLENGE_EXPIRED');
};

const refusesAnUnknownLink = async (setup: AuthContractSetup) => {
  const { auth, member } = await setup();
  await auth.requestPasswordReset({ email: member.email });
  const reset = auth.resetPassword({ token: UNKNOWN_TOKEN, newPassword: 'a-long-new-password' });
  await expectFailure(reset, 'RESET_TOKEN_INVALID');
};

const asksToSignInFirst = async (setup: AuthContractSetup) => {
  const { auth, member } = await setup();
  await expectFailure(auth.startTwoFactor(member.password), 'UNAUTHENTICATED');
};

/** What every adapter of staff sign-in must do, the same way the API does. */
export const describeStaffAuthContract = (adapter: string, setup: AuthContractSetup) => {
  describe(`${adapter}: staff sign-in contract`, () => {
    it('signs in with the password and a code, then out', () => signsInWithACode(setup));
    it('refuses a wrong password and says how many tries are left', () =>
      refusesAWrongPassword(setup));
    it('takes a code only after the password', () => needsThePasswordStepFirst(setup));
    it('takes any email for a reset and refuses an unknown link', () =>
      refusesAnUnknownLink(setup));
    it('asks to sign in before two-factor setup', () => asksToSignInFirst(setup));
  });
};
