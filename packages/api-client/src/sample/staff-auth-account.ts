import {
  backupCodesRequestSchema,
  changePasswordRequestSchema,
  passwordConfirmationSchema,
  twoFactorConfirmRequestSchema,
  twoFactorReplaceRequestSchema,
} from '@uplink/contracts';
import type { StaffAuthApi } from '../auth-port.ts';
import {
  answerAuth,
  checkCode,
  checkPassword,
  isRightCode,
  newBackupCodes,
  requireMember,
  SAMPLE_TOTP_KEY,
  type SampleAuthState,
  sessionOf,
} from './staff-auth-state.ts';
import { parseInput, sampleError } from './store.ts';

type AccountMethods =
  | 'startTwoFactor'
  | 'confirmTwoFactor'
  | 'disableTwoFactor'
  | 'newBackupCodes'
  | 'startReplaceTwoFactor'
  | 'confirmReplaceTwoFactor'
  | 'changePassword';

const totpUri = (email: string) =>
  `otpauth://totp/Uplink:${encodeURIComponent(email)}?secret=${SAMPLE_TOTP_KEY}&issuer=Uplink`;

const startTwoFactor = (state: SampleAuthState, password: string) => {
  const member = requireMember(state);
  checkPassword(member, parseInput(passwordConfirmationSchema, { password }).password);
  if (member.hasTotp) throw sampleError('TWO_FACTOR_ALREADY_ENABLED', 'Two-factor is on.');
  member.backupCodes = newBackupCodes();
  return {
    totpUri: totpUri(member.email),
    manualKey: SAMPLE_TOTP_KEY,
    backupCodes: [...member.backupCodes],
  };
};

const disableTwoFactor = (state: SampleAuthState, password: string) => {
  const member = requireMember(state);
  if (member.role === 'owner' || member.role === 'admin') {
    throw sampleError('FORBIDDEN', 'Owners and admins keep two-factor on.');
  }
  if (!member.hasTotp) throw sampleError('TWO_FACTOR_NOT_ENABLED', 'Two-factor is off.');
  checkPassword(member, password);
  member.hasTotp = false;
};

/** Two-factor and the password of the signed-in sample member. */
export const sampleAccountAuth = (state: SampleAuthState): Pick<StaffAuthApi, AccountMethods> => ({
  startTwoFactor: (password, options) =>
    answerAuth(state, options, () => startTwoFactor(state, password)),
  confirmTwoFactor: (request, options) =>
    answerAuth(state, options, () => {
      const member = requireMember(state);
      checkCode(parseInput(twoFactorConfirmRequestSchema, request).code);
      member.hasTotp = true;
      return { session: sessionOf(state, member) };
    }),
  disableTwoFactor: (password, options) =>
    answerAuth(state, options, () => {
      disableTwoFactor(state, password);
    }),
  newBackupCodes: (request, options) =>
    answerAuth(state, options, () => {
      const member = requireMember(state);
      const { password, code } = parseInput(backupCodesRequestSchema, request);
      checkPassword(member, password);
      checkCode(code);
      member.backupCodes = newBackupCodes();
      return { backupCodes: [...member.backupCodes] };
    }),
  startReplaceTwoFactor: (request, options) =>
    answerAuth(state, options, () => {
      const member = requireMember(state);
      const { password, ...step } = parseInput(twoFactorReplaceRequestSchema, request);
      checkPassword(member, password);
      if (!isRightCode(member, step)) throw sampleError('TWO_FACTOR_INVALID', 'Wrong code.');
      state.replacing = true;
      return { totpUri: totpUri(member.email), manualKey: SAMPLE_TOTP_KEY };
    }),
  confirmReplaceTwoFactor: (request, options) =>
    answerAuth(state, options, () => {
      requireMember(state);
      if (!state.replacing) throw sampleError('TWO_FACTOR_INVALID', 'Start again.');
      checkCode(parseInput(twoFactorConfirmRequestSchema, request).code);
      state.replacing = false;
    }),
  changePassword: (request, options) =>
    answerAuth(state, options, () => {
      const member = requireMember(state);
      const { currentPassword, newPassword } = parseInput(changePasswordRequestSchema, request);
      checkPassword(member, currentPassword);
      member.password = newPassword;
    }),
});
