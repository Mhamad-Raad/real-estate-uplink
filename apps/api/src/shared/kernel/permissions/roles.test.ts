import { staffRoleSchema } from '@uplink/contracts';
import { staffRole } from '@uplink/db';
import { describe, expect, it } from 'vitest';
import { STAFF_ROLES } from './roles.ts';

describe('staff roles', () => {
  it('are the contract roles, which the database accepts too', () => {
    expect(STAFF_ROLES).toEqual(staffRoleSchema.options);
    expect(staffRole.enumValues).toEqual([...STAFF_ROLES]);
  });
});
