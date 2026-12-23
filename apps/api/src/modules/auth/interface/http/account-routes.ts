import { createRoute } from '@hono/zod-openapi';
import {
  acceptedResponseSchema,
  changePasswordRequestSchema,
  passwordConfirmationSchema,
  signedInResponseSchema,
  twoFactorConfirmRequestSchema,
  twoFactorSetupResponseSchema,
} from '@uplink/contracts';
import { createStaffRouter, jsonBody } from '../../../../shared/http/router.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { cookiesOf, sendCookies } from './cookies.ts';
import { presentSession } from './presenters.ts';
import { ACCEPTED, answer } from './route-helpers.ts';
import type { SessionGuard, SignedInEnv } from './session-middleware.ts';

const tags = ['staff auth'];

const session = createRoute({
  method: 'get',
  path: '/session',
  tags,
  summary: 'The signed-in member and their session',
  responses: { 200: answer('Signed in', signedInResponseSchema) },
});

const startTwoFactor = createRoute({
  method: 'post',
  path: '/two-factor/setup',
  tags,
  summary: 'A new app secret and backup codes, shown once',
  request: { body: jsonBody(passwordConfirmationSchema) },
  responses: { 200: answer('Scan the code next', twoFactorSetupResponseSchema) },
});

const confirmTwoFactor = createRoute({
  method: 'post',
  path: '/two-factor/confirm',
  tags,
  summary: 'Turns two-factor on with a first code from the app',
  request: { body: jsonBody(twoFactorConfirmRequestSchema) },
  responses: { 200: answer('Two-factor is on', signedInResponseSchema) },
});

const disableTwoFactor = createRoute({
  method: 'post',
  path: '/two-factor/disable',
  tags,
  summary: 'Turns two-factor off (not for owners and admins)',
  request: { body: jsonBody(passwordConfirmationSchema) },
  responses: { 200: answer('Two-factor is off', acceptedResponseSchema) },
});

const changePassword = createRoute({
  method: 'post',
  path: '/password/change',
  tags,
  summary: 'A new password; every other session ends',
  request: { body: jsonBody(changePasswordRequestSchema) },
  responses: { 200: answer('Password changed', acceptedResponseSchema) },
});

/** The signed-in member's own account. Mounted at `/v1/staff/auth`. */
export const createAccountRoutes = (useCases: AuthUseCases, guard: SessionGuard) => {
  const router = createStaffRouter<SignedInEnv>();
  const setup = guard({ beforeTwoFactorSetup: true });
  router.use('/session', setup);
  router.use('/two-factor/setup', setup);
  router.use('/two-factor/confirm', setup);
  router.use('/two-factor/disable', guard());
  router.use('/password/change', guard());
  return router
    .openapi(session, (c) => c.json({ session: presentSession(c.var.signedIn) }, 200))
    .openapi(startTwoFactor, async (c) => {
      const { password } = c.req.valid('json');
      const setupResult = await useCases.startTwoFactor(
        cookiesOf(c),
        c.var.signedIn.staff,
        password,
      );
      return c.json({ ...setupResult, backupCodes: [...setupResult.backupCodes] }, 200);
    })
    .openapi(confirmTwoFactor, async (c) => {
      const cookies = cookiesOf(c);
      const { code } = c.req.valid('json');
      sendCookies(c, await useCases.confirmTwoFactor(cookies, c.var.staffContext, code));
      const signedIn = c.var.signedIn;
      const staff = { ...signedIn.staff, twoFactorEnabled: true };
      const refreshed = { ...signedIn, staff, twoFactorSetupRequired: false };
      return c.json({ session: presentSession(refreshed) }, 200);
    })
    .openapi(disableTwoFactor, async (c) => {
      const { password } = c.req.valid('json');
      const { staffContext, signedIn } = c.var;
      sendCookies(
        c,
        await useCases.disableTwoFactor(cookiesOf(c), staffContext, signedIn.staff, password),
      );
      return c.json(ACCEPTED, 200);
    })
    .openapi(changePassword, async (c) => {
      const cookies = cookiesOf(c);
      sendCookies(
        c,
        await useCases.changePassword(cookies, c.var.staffContext, c.req.valid('json')),
      );
      return c.json(ACCEPTED, 200);
    });
};
