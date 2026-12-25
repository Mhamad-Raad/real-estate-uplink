import { createRoute } from '@hono/zod-openapi';
import {
  acceptedResponseSchema,
  changePasswordRequestSchema,
  signedInResponseSchema,
} from '@uplink/contracts';
import { createStaffRouter, jsonBody } from '../../../../shared/http/router.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { cookiesOf, sendCookies } from './cookies.ts';
import { presentSession } from './presenters.ts';
import { ACCEPTED, answer } from './route-helpers.ts';
import type { SessionGuard, SignedInEnv } from './session-middleware.ts';

const tags = ['staff auth'];

/** The signed-in member's session and password. Mounted at `/v1/staff/auth`. */
export const createAccountRoutes = (useCases: AuthUseCases, guard: SessionGuard) => {
  const session = createRoute({
    method: 'get',
    path: '/session',
    tags,
    summary: 'The signed-in member and their session',
    // Owners and admins who still have to turn on two-factor need it to see that they must.
    middleware: [guard({ beforeTwoFactorSetup: true })] as const,
    responses: { 200: answer('Signed in', signedInResponseSchema) },
  });
  const changePassword = createRoute({
    method: 'post',
    path: '/password/change',
    tags,
    summary: 'A new password; every other session and every link ends',
    middleware: [guard()] as const,
    request: { body: jsonBody(changePasswordRequestSchema) },
    responses: { 200: answer('Password changed', acceptedResponseSchema) },
  });
  return createStaffRouter<SignedInEnv>()
    .openapi(session, (c) => c.json({ session: presentSession(c.var.signedIn) }, 200))
    .openapi(changePassword, async (c) => {
      const { staffContext, signedIn } = c.var;
      const writes = await useCases.changePassword(
        cookiesOf(c),
        staffContext,
        signedIn.staff,
        c.req.valid('json'),
      );
      sendCookies(c, writes);
      return c.json(ACCEPTED, 200);
    });
};
