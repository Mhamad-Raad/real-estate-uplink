import { createRoute } from '@hono/zod-openapi';
import {
  acceptedResponseSchema,
  backupCodesRequestSchema,
  backupCodesResponseSchema,
  passwordConfirmationSchema,
  signedInResponseSchema,
  twoFactorConfirmRequestSchema,
  twoFactorReplaceRequestSchema,
  twoFactorReplaceResponseSchema,
  twoFactorSetupResponseSchema,
} from '@uplink/contracts';
import { createStaffRouter, jsonBody } from '../../../../shared/http/router.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { cookiesOf, sendCookies } from './cookies.ts';
import { presentSession } from './presenters.ts';
import { ACCEPTED, answer } from './route-helpers.ts';
import type { SessionGuard, SignedInEnv } from './session-middleware.ts';

const tags = ['staff auth'];

type Guards = { readonly setup: ReturnType<SessionGuard>; readonly full: ReturnType<SessionGuard> };

const firstSetupRoutes = ({ setup }: Guards) => ({
  start: createRoute({
    method: 'post',
    path: '/two-factor/setup',
    tags,
    summary: 'A new app secret and backup codes, shown once',
    middleware: [setup] as const,
    request: { body: jsonBody(passwordConfirmationSchema) },
    responses: { 200: answer('Scan the code next', twoFactorSetupResponseSchema) },
  }),
  confirm: createRoute({
    method: 'post',
    path: '/two-factor/confirm',
    tags,
    summary: 'Turns two-factor on with a first code from the app',
    middleware: [setup] as const,
    request: { body: jsonBody(twoFactorConfirmRequestSchema) },
    responses: { 200: answer('Two-factor is on', signedInResponseSchema) },
  }),
});

const laterRoutes = ({ full }: Guards) => ({
  disable: createRoute({
    method: 'post',
    path: '/two-factor/disable',
    tags,
    summary: 'Turns two-factor off (not for owners and admins)',
    middleware: [full] as const,
    request: { body: jsonBody(passwordConfirmationSchema) },
    responses: { 200: answer('Two-factor is off', acceptedResponseSchema) },
  }),
  backupCodes: createRoute({
    method: 'post',
    path: '/two-factor/backup-codes',
    tags,
    summary: 'New backup codes (password and a code from the app); the old ones stop working',
    middleware: [full] as const,
    request: { body: jsonBody(backupCodesRequestSchema) },
    responses: { 200: answer('Shown once', backupCodesResponseSchema) },
  }),
  replace: createRoute({
    method: 'post',
    path: '/two-factor/replace',
    tags,
    summary:
      'A new app secret for a new phone (password and a current code); the old app works until it is confirmed',
    middleware: [full] as const,
    request: { body: jsonBody(twoFactorReplaceRequestSchema) },
    responses: { 200: answer('Scan the code next', twoFactorReplaceResponseSchema) },
  }),
  confirmReplace: createRoute({
    method: 'post',
    path: '/two-factor/replace/confirm',
    tags,
    summary: 'Switches to the new app with its first code',
    middleware: [full] as const,
    request: { body: jsonBody(twoFactorConfirmRequestSchema) },
    responses: { 200: answer('The new app is in use', acceptedResponseSchema) },
  }),
});

const guardsOf = (guard: SessionGuard): Guards => ({
  setup: guard({ beforeTwoFactorSetup: true }),
  full: guard(),
});

/** Turning two-factor on, the first time. Mounted at `/v1/staff/auth`. */
export const createTwoFactorRoutes = (useCases: AuthUseCases, guard: SessionGuard) => {
  const first = firstSetupRoutes(guardsOf(guard));
  return createStaffRouter<SignedInEnv>()
    .openapi(first.start, async (c) => {
      const { password } = c.req.valid('json');
      const { staffContext, signedIn } = c.var;
      const result = await useCases.startTwoFactor(
        cookiesOf(c),
        staffContext,
        signedIn.staff,
        password,
      );
      return c.json({ ...result, backupCodes: [...result.backupCodes] }, 200);
    })
    .openapi(first.confirm, async (c) => {
      const { code } = c.req.valid('json');
      const { staffContext, signedIn } = c.var;
      const writes = await useCases.confirmTwoFactor(
        cookiesOf(c),
        staffContext,
        signedIn.staff,
        code,
      );
      sendCookies(c, writes);
      // The library replaced the session: answer with the new one, read from its cookie.
      const header = writes.length > 0 ? cookieHeaderOf(writes) : cookiesOf(c).header;
      const refreshed = await useCases.resolveSession({ header });
      return c.json({ session: presentSession(refreshed ?? signedIn) }, 200);
    });
};

/** Turning two-factor off, new backup codes, and a new phone. Mounted at `/v1/staff/auth`. */
export const createTwoFactorRecoveryRoutes = (useCases: AuthUseCases, guard: SessionGuard) => {
  const later = laterRoutes(guardsOf(guard));
  return createStaffRouter<SignedInEnv>()
    .openapi(later.disable, async (c) => {
      const { password } = c.req.valid('json');
      const { staffContext, signedIn } = c.var;
      sendCookies(
        c,
        await useCases.disableTwoFactor(cookiesOf(c), staffContext, signedIn.staff, password),
      );
      return c.json(ACCEPTED, 200);
    })
    .openapi(later.backupCodes, async (c) => {
      const { staffContext, signedIn } = c.var;
      const codes = await useCases.newBackupCodes(
        cookiesOf(c),
        staffContext,
        signedIn.staff,
        c.req.valid('json'),
      );
      return c.json({ backupCodes: [...codes] }, 200);
    })
    .openapi(later.replace, async (c) => {
      const { staffContext, signedIn } = c.var;
      const started = await useCases.startReplaceTwoFactor(
        cookiesOf(c),
        staffContext,
        signedIn.staff,
        c.req.valid('json'),
      );
      return c.json(started, 200);
    })
    .openapi(later.confirmReplace, async (c) => {
      const { code } = c.req.valid('json');
      const { staffContext, signedIn } = c.var;
      const cookies = await useCases.confirmReplaceTwoFactor(staffContext, signedIn.staff, {
        code,
        currentSessionId: signedIn.session.id,
      });
      sendCookies(c, cookies);
      return c.json(ACCEPTED, 200);
    });
};

/** The cookies just set, as the next request would send them. */
const cookieHeaderOf = (writes: readonly string[]) =>
  writes.map((write) => write.split(';', 1)[0] ?? '').join('; ');
