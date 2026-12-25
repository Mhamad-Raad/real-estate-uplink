import type { Context, MiddlewareHandler } from 'hono';
import { UnauthenticatedError } from '../kernel/errors.ts';
import type { Actor } from '../kernel/permissions/index.ts';
import type { StaffContext } from '../kernel/staff-context.ts';
import type { AppEnv } from './app-env.ts';

/**
 * Finds the signed-in staff member of a request, or null. Staff sign-in supplies the real one;
 * until then the API is wired with `noStaffSignIn`, so every staff route answers 401.
 */
export type ResolveActor = (c: Context<AppEnv>) => Promise<Actor | null>;

export const noStaffSignIn: ResolveActor = () => Promise.resolve(null);

/**
 * Staff routes run only for a signed-in staff member. Their answers are private to that person,
 * so no shared cache may keep them.
 */
export const requireStaff =
  (resolveActor: ResolveActor): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    // Set first, so refusals carry it too.
    c.header('Cache-Control', 'private, no-store');
    const actor = await resolveActor(c);
    if (actor === null) throw new UnauthenticatedError();
    c.set('actor', actor);
    await next();
  };

/** Who is acting and from where, for the use cases. Only valid behind `requireStaff`. */
export const staffContextOf = (c: Context<AppEnv>): StaffContext => {
  const actor = c.get('actor');
  if (actor === undefined) throw new UnauthenticatedError();
  return { actor, ip: c.var.clientIp, requestId: c.var.requestId };
};
