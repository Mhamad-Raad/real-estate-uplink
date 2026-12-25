import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { StaffChangeNotAllowedError } from './auth-errors.ts';
import type { StaffAccount } from './staff-account.ts';

export type StaffChange = { readonly role: StaffRole; readonly isActive: boolean };

/**
 * Nobody changes their own role or turns themselves off (they could lock everyone out by
 * mistake), and the last active owner always stays an active owner. Sample rows are not owners
 * anyone signs in as, so they never count as the last one.
 */
export const ensureStaffChangeAllowed = (input: {
  readonly actorId: string;
  readonly target: StaffAccount;
  readonly change: StaffChange;
  readonly activeOwners: number;
}): void => {
  const { actorId, target, change, activeOwners } = input;
  const changes = change.role !== target.role || change.isActive !== target.isActive;
  if (!changes) return;
  if (target.id === actorId) throw new StaffChangeNotAllowedError('self');
  const wasActiveOwner = target.role === 'owner' && target.isActive && !target.isSample;
  const staysActiveOwner = change.role === 'owner' && change.isActive;
  if (wasActiveOwner && !staysActiveOwner && activeOwners <= 1) {
    throw new StaffChangeNotAllowedError('lastOwner');
  }
};
