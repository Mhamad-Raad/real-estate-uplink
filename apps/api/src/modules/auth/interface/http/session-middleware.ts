import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv, StaffEnv } from '../../../../shared/http/app-env.ts';
import { UnauthenticatedError } from '../../../../shared/kernel/errors.ts';
import type { Actor } from '../../../../shared/kernel/permissions/index.ts';
import { staffContextOf, type ResolvedSession } from '../../application/staff-session.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { TwoFactorSetupRequiredError } from '../../domain/auth-errors.ts';
import { toActor } from '../../domain/staff-account.ts';
import { cookiesOf, sendCookies, sessionReadOf } from './cookies.ts';

export type SignedInEnv = {
  Variables: StaffEnv['Variables'] & { signedIn: ResolvedSession };
};

export type SessionGuardOptions = {
  /** For the few routes an owner or admin may use before turning on two-factor. */
  readonly beforeTwoFactorSetup?: boolean;
};

type Resolve = Pick<AuthUseCases, 'resolveSession'>;

/**
 * The live session of a request, or null. Passes on a refreshed cookie, and keeps owners and
 * admins without two-factor to the routes that set it up.
 */
const resolveFor = async <E extends AppEnv>(
  useCases: Resolve,
  c: Context<E>,
  beforeTwoFactorSetup: boolean,
) => {
  c.header('Cache-Control', 'private, no-store');
  const resolved = await useCases.resolveSession(cookiesOf(c), sessionReadOf(c));
  if (resolved === null) return null;
  sendCookies(c, resolved.cookies);
  if (resolved.twoFactorSetupRequired && !beforeTwoFactorSetup) {
    throw new TwoFactorSetupRequiredError();
  }
  return resolved;
};

/** Lets a request through only with a live staff session, and gives routes who is acting. */
export const createSessionGuard =
  (useCases: Resolve) =>
  ({ beforeTwoFactorSetup = false }: SessionGuardOptions = {}): MiddlewareHandler<SignedInEnv> =>
  async (c, next) => {
    const resolved = await resolveFor(useCases, c, beforeTwoFactorSetup);
    if (resolved === null) throw new UnauthenticatedError();
    c.set('signedIn', resolved);
    c.set(
      'staffContext',
      staffContextOf(resolved, { ip: c.var.clientIp, requestId: c.var.requestId }),
    );
    await next();
  };

export type SessionGuard = ReturnType<typeof createSessionGuard>;

/**
 * Runs the given middleware only for a browser without a signed device cookie. The member's own
 * browsers skip the rough per-address cap, which strangers on the same network could fill; their
 * per-device limits still apply in the use cases.
 */
export const unlessKnownDevice =
  (
    useCases: Pick<AuthUseCases, 'carriesKnownDevice'>,
    middleware: MiddlewareHandler<AppEnv>,
  ): MiddlewareHandler<AppEnv> =>
  (c, next) =>
    useCases.carriesKnownDevice(cookiesOf(c)) ? next() : middleware(c, next);

/**
 * The same check, as a function from a request to who is acting: the shape other modules'
 * staff routes take (`ResolveActor`).
 */
export const createResolveActor =
  (useCases: Resolve) =>
  async (c: Context<AppEnv>): Promise<Actor | null> => {
    const resolved = await resolveFor(useCases, c, false);
    return resolved === null ? null : toActor(resolved.staff);
  };
