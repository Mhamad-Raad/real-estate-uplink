import type { CookieWrites, KnownDevices, StaffRepository } from './ports.ts';

/**
 * Forgets every browser the member used, then remembers this one again with the new epoch: the
 * browser that just proved it is the member's stays known.
 */
export const forgetDevicesButThis = async (
  deps: { readonly staff: StaffRepository; readonly devices: KnownDevices },
  staffId: string,
): Promise<CookieWrites> => {
  await deps.staff.forgetDevices(staffId);
  const member = await deps.staff.findById(staffId);
  return member === null ? [] : deps.devices.remember(member);
};
