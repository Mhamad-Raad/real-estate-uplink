import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '../errors.ts';
import { can, ensureCan, viewScope } from './policy.ts';
import {
  STAFF_ACTIONS,
  STAFF_ROLES,
  type Actor,
  type StaffAction,
  type StaffRole,
} from './roles.ts';

// PLAN §7, row by row, in the order of STAFF_ROLES: owner, admin, agent, photographer, viewer.
const MATRIX: Readonly<
  Record<StaffAction, readonly [boolean, boolean, boolean, boolean, boolean]>
> = {
  'dashboard.view': [true, true, true, true, true],
  'referenceData.view': [true, true, true, true, true],
  'listing.create': [true, true, true, false, false],
  'listing.edit': [true, true, true, false, false],
  'listing.setPrices': [true, true, true, false, false],
  'listing.assignPhotographer': [true, true, true, false, false],
  'listing.publish': [true, true, false, false, false],
  'listing.archive': [true, true, false, false, false],
  'listing.viewPrivate': [true, true, true, false, false],
  'media.upload': [true, true, true, true, false],
  'tour.build': [true, true, true, true, false],
  'submission.manage': [true, true, true, false, false],
  'lead.manage': [true, true, true, false, false],
  'homeSection.manage': [true, true, false, false, false],
  'listing.feature': [true, true, false, false, false],
  'area.manage': [true, true, false, false, false],
  'setting.manage': [true, true, false, false, false],
  'staff.manage': [true, false, false, false, false],
};

const actor = (role: StaffRole): Actor => ({ id: `${role}-1`, role });
const ownTask = (who: Actor) => ({ assigneeId: who.id });

const cases = STAFF_ACTIONS.flatMap((action) =>
  STAFF_ROLES.map((role, column) => [role, action, MATRIX[action][column]] as const),
);

describe('can', () => {
  it('covers every action in the matrix', () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...STAFF_ACTIONS].sort());
  });

  it.each(cases)('%s may %s on their own task: %s', (role, action, allowed) => {
    const who = actor(role);
    expect(can(who, action, ownTask(who))).toBe(allowed);
  });

  it('lets a photographer read reference data outside their tasks', () => {
    const photographer = actor('photographer');
    expect(can(photographer, 'referenceData.view')).toBe(true);
    expect(can(photographer, 'referenceData.view', { assigneeId: 'someone-else' })).toBe(true);
  });

  const SCOPED = STAFF_ACTIONS.filter((action) => action !== 'referenceData.view');
  it.each(SCOPED)('keeps a photographer to their own tasks for %s', (action) => {
    const photographer = actor('photographer');
    expect(can(photographer, action)).toBe(false);
    expect(can(photographer, action, { assigneeId: null })).toBe(false);
    expect(can(photographer, action, { assigneeId: 'someone-else' })).toBe(false);
  });

  it('does not need a resource for the other roles', () => {
    expect(can(actor('viewer'), 'dashboard.view')).toBe(true);
    expect(can(actor('agent'), 'listing.edit', { assigneeId: 'someone-else' })).toBe(true);
    expect(can(actor('admin'), 'listing.publish')).toBe(true);
  });
});

describe('ensureCan', () => {
  it('passes when allowed', () => {
    expect(() => {
      ensureCan(actor('owner'), 'staff.manage');
    }).not.toThrow();
  });

  it('throws a forbidden error naming the action', () => {
    expect(() => {
      ensureCan(actor('admin'), 'staff.manage');
    }).toThrow(ForbiddenError);
    expect(() => {
      ensureCan(actor('viewer'), 'listing.edit');
    }).toThrow('Not allowed to listing.edit');
  });
});

describe('viewScope', () => {
  it('keeps photographers to the houses assigned to them', () => {
    expect(viewScope(actor('photographer'))).toEqual({
      kind: 'assignedTo',
      staffId: 'photographer-1',
    });
  });

  it.each(['owner', 'admin', 'agent', 'viewer'] as const)('lets %s see every house', (role) => {
    expect(viewScope(actor(role))).toEqual({ kind: 'all' });
  });
});
