import { keepsAnOwner, staffRoleSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { ensureStaffChangeAllowed, type StaffChange } from './staff-changes.ts';
import type { StaffAccount } from './staff-account.ts';

// The domain imports no package, so it writes the rule out; the dashboard checks the contracts'
// copy before it sends. This keeps both in step.

const CHANGES: readonly StaffChange[] = staffRoleSchema.options.flatMap((role) =>
  [true, false].map((isActive) => ({ role, isActive })),
);

const member = (id: string, overrides: Partial<StaffAccount>) => staffAccount({ id, ...overrides });
const actor = member('actor', { role: 'owner' });
const owner = member('owner', { role: 'owner' });

const TEAMS: readonly (readonly [string, readonly StaffAccount[]])[] = [
  ['one owner', [owner, member('agent', {})]],
  ['two owners', [owner, actor]],
  ['an owner turned off', [owner, member('off', { role: 'owner', isActive: false })]],
  ['a sample owner', [owner, member('sample', { role: 'owner', isSample: true })]],
  ['no active owner', [member('admin', { role: 'admin' }), member('agent', {})]],
];

/** The API's answer to an owner who is not the member they change. */
const apiAllows = (team: readonly StaffAccount[], target: StaffAccount, change: StaffChange) => {
  const activeOwners = team.filter(
    ({ role, isActive, isSample }) => role === 'owner' && isActive && !isSample,
  ).length;
  try {
    ensureStaffChangeAllowed({ actorId: 'someone-else', target, change, activeOwners });
    return true;
  } catch {
    return false;
  }
};

describe('keeping an active owner', () => {
  it.each(TEAMS)('refuses what the dashboard refuses in a team with %s', (_, team) => {
    for (const target of team) {
      for (const change of CHANGES) {
        expect({ id: target.id, change, allowed: apiAllows(team, target, change) }).toEqual({
          id: target.id,
          change,
          allowed: keepsAnOwner(team, target.id, change),
        });
      }
    }
  });
});
