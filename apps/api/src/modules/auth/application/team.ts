import type { Background } from '../../../shared/kernel/background.ts';
import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { DEFAULT_LOCALE } from '../../../shared/kernel/locale.ts';
import type { Mailer } from '../../../shared/kernel/mailer.ts';
import type { RateLimiter } from '../../../shared/kernel/rate-limit.ts';
import { ensureCan, type StaffRole } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { StaffChangeNotAllowedError, StaffEmailTakenError } from '../domain/auth-errors.ts';
import { INVITE_LINK_SECONDS, RESET_LINK_SECONDS } from '../domain/session-policy.ts';
import { PASSWORD_LINK_PER_OWNER } from '../domain/sign-in-limits.ts';
import { mayGetPasswordLink, normalizeEmail, type StaffAccount } from '../domain/staff-account.ts';
import { ensureStaffChangeAllowed, type StaffChange } from '../domain/staff-changes.ts';
import { passwordEmail } from './password-email.ts';
import type { AuthGateway, NewStaff, PasswordLinks, StaffRepository } from './ports.ts';

export type TeamDependencies = {
  readonly gateway: AuthGateway;
  readonly staff: StaffRepository;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly mailer: Mailer;
  readonly background: Background;
  readonly links: PasswordLinks;
  readonly limiter: RateLimiter;
};

export type InviteInput = {
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
};

const snapshot = (staff: StaffAccount) => ({
  role: staff.role,
  isActive: staff.isActive,
  version: staff.version,
});

/** The new member gets an email with a link to choose their own password; sample rows never. */
export const createSendInvite = (deps: TeamDependencies) => async (staff: StaffAccount) => {
  if (!mayGetPasswordLink(staff)) return;
  const token = await deps.gateway.issuePasswordToken(staff.id, INVITE_LINK_SECONDS);
  const link = deps.links.passwordPage(token);
  await deps.mailer.send(passwordEmail('invite', staff, link, INVITE_LINK_SECONDS / 3600));
};

const sendInviteLater = (deps: TeamDependencies, staff: StaffAccount) => {
  const send = createSendInvite(deps);
  deps.background.run('staff.inviteEmail', () => send(staff));
};

const createStaffRow = async (deps: TeamDependencies, input: InviteInput) => {
  const row: NewStaff = { ...input, email: normalizeEmail(input.email), locale: DEFAULT_LOCALE };
  const created = await deps.staff.create(row);
  if (created === null) throw new StaffEmailTakenError();
  return created;
};

/** Only the owner manages the team (PLAN §7). No one signs up by themselves. */
export const createInviteStaff =
  (deps: TeamDependencies) =>
  async (context: StaffContext, input: InviteInput): Promise<StaffAccount> => {
    ensureCan(context.actor, 'staff.manage');
    const created = await deps.transactions.run(async () => {
      const staff = await createStaffRow(deps, input);
      await deps.audit.recordStaffWrite(context, {
        action: 'staff.create',
        entity: 'staff',
        entityId: staff.id,
        before: null,
        after: snapshot(staff),
      });
      return staff;
    });
    sendInviteLater(deps, created);
    return created;
  };

/**
 * Changes a member's role, or turns them off; turning off ends all their sessions and links at
 * once and forgets their browsers.
 */
export const createUpdateStaff =
  (deps: TeamDependencies) =>
  async (
    context: StaffContext,
    id: string,
    input: StaffChange & { readonly version: number },
  ): Promise<StaffAccount> => {
    ensureCan(context.actor, 'staff.manage');
    return deps.transactions.run(async () => {
      const target = await deps.staff.findById(id);
      if (target === null) throw new NotFoundError('staff');
      if (target.version !== input.version) throw new VersionConflictError('staff');
      await deps.staff.lockOwners();
      const activeOwners = await deps.staff.countActiveOwners();
      ensureStaffChangeAllowed({ actorId: context.actor.id, target, change: input, activeOwners });
      const updated = await deps.staff.update(id, input.version, input);
      if (updated === null) throw new VersionConflictError('staff');
      if (!updated.isActive) {
        await deps.staff.endSessions(id);
        await deps.staff.endLinks(id);
        await deps.staff.forgetDevices(id);
      }
      const action = target.isActive && !updated.isActive ? 'staff.disable' : 'staff.update';
      await deps.audit.recordStaffWrite(context, {
        action,
        entity: 'staff',
        entityId: id,
        before: snapshot(target),
        after: snapshot(updated),
      });
      return updated;
    });
  };

/**
 * The owner sends an existing member a link to set a new password, for when the member cannot
 * get one themselves (someone keeps using up their reset emails). Outside the daily cap of
 * reset emails, counted per owner instead. Sent before the answer, so the owner knows it went.
 * Not to themselves (they have the reset page), like every other change to oneself here. Every
 * try is recorded, also one whose email failed.
 */
export const createSendPasswordLink =
  (deps: TeamDependencies) =>
  async (context: StaffContext, id: string): Promise<void> => {
    ensureCan(context.actor, 'staff.manage');
    await deps.limiter(PASSWORD_LINK_PER_OWNER, context.actor.id);
    const target = await deps.staff.findById(id);
    if (target === null) throw new NotFoundError('staff');
    if (target.id === context.actor.id) throw new StaffChangeNotAllowedError('self');
    if (!mayGetPasswordLink(target)) throw new StaffChangeNotAllowedError('noPasswordLink');
    const record = (outcome: 'sent' | 'failed') =>
      deps.audit.recordStaffWrite(context, {
        action: 'staff.sendPasswordLink',
        entity: 'staff',
        entityId: target.id,
        before: null,
        after: { outcome },
      });
    try {
      const token = await deps.gateway.issuePasswordToken(target.id, RESET_LINK_SECONDS);
      const link = deps.links.passwordPage(token);
      await deps.mailer.send(passwordEmail('reset', target, link, RESET_LINK_SECONDS / 3600));
    } catch (error) {
      await record('failed');
      throw error;
    }
    await record('sent');
  };

/**
 * The first owner, from a script on the server: there is nobody yet to invite them. Refuses
 * once any real owner exists, so it cannot be used to add a second one. The script sends the
 * invite itself (`createSendInvite`), so it can say whether the email went out.
 */
export const createBootstrapOwner =
  (deps: TeamDependencies) =>
  async (input: { readonly name: string; readonly email: string }): Promise<StaffAccount> => {
    const owner = await deps.transactions.run(async () => {
      await deps.staff.lockOwners();
      if ((await deps.staff.countOwners()) > 0) throw new StaffChangeNotAllowedError('ownerExists');
      const staff = await createStaffRow(deps, { ...input, role: 'owner' });
      await deps.audit.recordSystemWrite({
        action: 'staff.create',
        entity: 'staff',
        entityId: staff.id,
        before: null,
        after: snapshot(staff),
      });
      return staff;
    });
    return owner;
  };
