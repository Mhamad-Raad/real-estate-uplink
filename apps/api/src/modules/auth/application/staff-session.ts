import type { Clock } from '../../../shared/kernel/clock.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { isPastMaxAge } from '../domain/session-policy.ts';
import { toActor } from '../domain/staff-account.ts';
import type {
  AuthCookies,
  AuthGateway,
  CookieWrites,
  SessionRead,
  StaffRepository,
} from './ports.ts';
import { signedInSession, type SignedInSession } from './signed-in-session.ts';

export type SessionDependencies = {
  readonly gateway: AuthGateway;
  readonly staff: StaffRepository;
  readonly clock: Clock;
};

export type ResolvedSession = SignedInSession & {
  readonly cookies: CookieWrites;
};

/**
 * The signed-in member behind the cookies, or null. A session of a member who was turned off, or
 * one past its 30 days, is ended here too, so it never works again.
 */
export const createResolveSession =
  (deps: SessionDependencies) =>
  async (
    cookies: AuthCookies,
    read: SessionRead = { refresh: true },
  ): Promise<ResolvedSession | null> => {
    const found = await deps.gateway.session(cookies, read);
    if (found === null) return null;
    const staff = await deps.staff.findById(found.session.staffId);
    const tooOld = isPastMaxAge(found.session.signedInAt, deps.clock.now());
    if (staff === null || !staff.isActive || tooOld) {
      await deps.staff.endSession(found.session.id);
      return null;
    }
    return { ...signedInSession(staff, found.session), cookies: found.cookies };
  };

/** What a staff use case gets: who is acting and from where. */
export const staffContextOf = (
  resolved: SignedInSession,
  request: { readonly ip: string | null; readonly requestId: string },
): StaffContext => ({ actor: toActor(resolved.staff), ...request });

/** Ends the session the cookies belong to, if any, and always clears the cookies. */
export const createSignOut =
  (deps: SessionDependencies & { readonly audit: AuditTrail }) =>
  async (cookies: AuthCookies, context: StaffContext | null): Promise<CookieWrites> => {
    const cleared = await deps.gateway.signOut(cookies);
    if (context !== null) {
      await deps.audit.recordStaffWrite(context, {
        action: 'staff.signOut',
        entity: 'staff',
        entityId: context.actor.id,
        before: null,
        after: { outcome: 'signedOut' },
      });
    }
    return cleared;
  };
