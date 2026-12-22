import { staffRole } from '@uplink/db';
import { describe, expect, it } from 'vitest';
import { STAFF_ROLES } from './roles.ts';

describe('staff roles', () => {
  it('are the same as the roles the database accepts', () => {
    expect(staffRole.enumValues).toEqual([...STAFF_ROLES]);
  });
});
