import type { StaffAccount } from './staff-account.ts';

/** A browser where a member finished a sign-in, as its signed cookie says. */
export type KnownDevice = {
  readonly staffId: string;
  readonly deviceId: string;
  /** The member's device epoch when it was remembered; a newer one forgets it. */
  readonly epoch: number;
};

/** The device counts only for the member it was remembered for, and only until they forget it. */
export const isKnownDeviceOf = (
  device: KnownDevice | null,
  member: StaffAccount | null,
): device is KnownDevice =>
  device !== null &&
  member !== null &&
  member.isActive &&
  device.staffId === member.id &&
  device.epoch === member.deviceEpoch;
