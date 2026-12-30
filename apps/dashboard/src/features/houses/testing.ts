import type { SignedInStaff, StaffRole } from '@uplink/contracts';

/** A signed-in member in a role, for tests of what each role sees. */
export const memberAs = (role: StaffRole): SignedInStaff => ({
  id: '00000000-0000-7000-8000-0000000000aa',
  name: 'Sample member',
  email: 'member.sample@example.com',
  role,
  locale: 'en',
  hasTotp: true,
});
