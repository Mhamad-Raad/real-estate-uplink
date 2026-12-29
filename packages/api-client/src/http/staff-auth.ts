import {
  acceptedResponseSchema,
  backupCodesResponseSchema,
  signedInResponseSchema,
  signInResponseSchema,
  twoFactorReplaceResponseSchema,
  twoFactorSetupResponseSchema,
} from '@uplink/contracts';
import type { StaffAuthApi } from '../auth-port.ts';
import { isUplinkApiError } from '../errors.ts';
import type { CallOptions } from '../port.ts';
import { type HttpClient, route } from './http-client.ts';

const AUTH = '/v1/staff/auth';

/** A null session is an answer: the session check must not send anyone to sign in. */
const sessionOf = async (client: HttpClient, options: CallOptions | undefined) => {
  try {
    const { session } = await client.call({
      method: 'GET',
      path: `${AUTH}/session`,
      answer: signedInResponseSchema,
      signal: options?.signal,
      signedOutIsAnswer: true,
    });
    return session;
  } catch (error) {
    if (isUplinkApiError(error) && error.code === 'UNAUTHENTICATED') return null;
    throw error;
  }
};

type SignInMethods =
  | 'signIn'
  | 'verifyTwoFactor'
  | 'signOut'
  | 'getSession'
  | 'requestPasswordReset'
  | 'resetPassword';

const signInSteps = (client: HttpClient): Pick<StaffAuthApi, SignInMethods> => {
  const accepted = route(client, 'POST', acceptedResponseSchema);
  const signedIn = route(client, 'POST', signedInResponseSchema);
  return {
    signIn: (request, options) =>
      route(client, 'POST', signInResponseSchema)(`${AUTH}/sign-in`, request, options),
    verifyTwoFactor: (request, options) => signedIn(`${AUTH}/two-factor/verify`, request, options),
    signOut: async (options) => {
      await accepted(`${AUTH}/sign-out`, {}, options);
    },
    getSession: (options) => sessionOf(client, options),
    requestPasswordReset: async (request, options) => {
      await accepted(`${AUTH}/password/reset-request`, request, options);
    },
    resetPassword: async (request, options) => {
      await accepted(`${AUTH}/password/reset`, request, options);
    },
  };
};

const accountSteps = (client: HttpClient): Omit<StaffAuthApi, SignInMethods> => {
  const accepted = route(client, 'POST', acceptedResponseSchema);
  return {
    startTwoFactor: (password, options) =>
      route(client, 'POST', twoFactorSetupResponseSchema)(
        `${AUTH}/two-factor/setup`,
        { password },
        options,
      ),
    confirmTwoFactor: (request, options) =>
      route(client, 'POST', signedInResponseSchema)(`${AUTH}/two-factor/confirm`, request, options),
    disableTwoFactor: async (password, options) => {
      await accepted(`${AUTH}/two-factor/disable`, { password }, options);
    },
    newBackupCodes: (request, options) =>
      route(client, 'POST', backupCodesResponseSchema)(
        `${AUTH}/two-factor/backup-codes`,
        request,
        options,
      ),
    startReplaceTwoFactor: (request, options) =>
      route(client, 'POST', twoFactorReplaceResponseSchema)(
        `${AUTH}/two-factor/replace`,
        request,
        options,
      ),
    confirmReplaceTwoFactor: async (request, options) => {
      await accepted(`${AUTH}/two-factor/replace/confirm`, request, options);
    },
    changePassword: async (request, options) => {
      await accepted(`${AUTH}/password/change`, request, options);
    },
  };
};

/** Staff sign-in over HTTP. The session and the code step travel in httpOnly cookies only. */
export const httpStaffAuth = (client: HttpClient): StaffAuthApi => ({
  ...signInSteps(client),
  ...accountSteps(client),
});
