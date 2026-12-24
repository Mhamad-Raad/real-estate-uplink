import { createRoute } from '@hono/zod-openapi';
import {
  acceptedResponseSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signedInResponseSchema,
  signInRequestSchema,
  signInResponseSchema,
  twoFactorVerifyRequestSchema,
} from '@uplink/contracts';
import { createRouter, jsonBody } from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../application/staff-session.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { cookiesOf, requestMetaOf, sendCookies } from './cookies.ts';
import { presentSession } from './presenters.ts';
import { ACCEPTED, answer } from './route-helpers.ts';

const tags = ['staff auth'];

const signIn = createRoute({
  method: 'post',
  path: '/sign-in',
  tags,
  summary: 'Email and password; the code from the app may be needed next',
  request: { body: jsonBody(signInRequestSchema) },
  responses: { 200: answer('Signed in, or the code is needed', signInResponseSchema) },
});

const verifyTwoFactor = createRoute({
  method: 'post',
  path: '/two-factor/verify',
  tags,
  summary: 'The code from the app, or a backup code, after the password',
  request: { body: jsonBody(twoFactorVerifyRequestSchema) },
  responses: { 200: answer('Signed in', signedInResponseSchema) },
});

const signOut = createRoute({
  method: 'post',
  path: '/sign-out',
  tags,
  summary: 'Ends this session',
  responses: { 200: answer('Signed out', acceptedResponseSchema) },
});

const requestReset = createRoute({
  method: 'post',
  path: '/password/reset-request',
  tags,
  summary: 'Emails a link to set a new password (same answer for any email)',
  request: { body: jsonBody(passwordResetRequestSchema) },
  responses: { 200: answer('Taken', acceptedResponseSchema) },
});

const confirmReset = createRoute({
  method: 'post',
  path: '/password/reset',
  tags,
  summary:
    'Sets a new password with the link token; every session ends, this browser becomes known',
  request: { body: jsonBody(passwordResetConfirmSchema) },
  responses: { 200: answer('Password set', acceptedResponseSchema) },
});

/** The routes used before anyone is signed in. Mounted at `/v1/staff/auth`. */
export const createSignInRoutes = (useCases: AuthUseCases) =>
  createRouter()
    .openapi(signIn, async (c) => {
      const outcome = await useCases.signIn(cookiesOf(c), c.req.valid('json'), requestMetaOf(c));
      sendCookies(c, outcome.cookies);
      return outcome.kind === 'twoFactorRequired'
        ? c.json({ status: 'twoFactorRequired' as const }, 200)
        : c.json({ status: 'signedIn' as const, session: presentSession(outcome.signedIn) }, 200);
    })
    .openapi(verifyTwoFactor, async (c) => {
      const { signedIn, cookies } = await useCases.verifyTwoFactor(
        cookiesOf(c),
        c.req.valid('json'),
        requestMetaOf(c),
      );
      sendCookies(c, cookies);
      return c.json({ session: presentSession(signedIn) }, 200);
    })
    .openapi(signOut, async (c) => {
      const cookies = cookiesOf(c);
      const resolved = await useCases.resolveSession(cookies);
      const request = { ip: c.var.clientIp, requestId: c.var.requestId };
      const context = resolved === null ? null : staffContextOf(resolved, request);
      sendCookies(c, await useCases.signOut(cookies, context));
      return c.json(ACCEPTED, 200);
    })
    .openapi(requestReset, async (c) => {
      await useCases.requestPasswordReset(cookiesOf(c), c.req.valid('json'), requestMetaOf(c));
      return c.json(ACCEPTED, 200);
    })
    .openapi(confirmReset, async (c) => {
      sendCookies(c, await useCases.confirmPasswordReset(c.req.valid('json'), requestMetaOf(c)));
      return c.json(ACCEPTED, 200);
    });
