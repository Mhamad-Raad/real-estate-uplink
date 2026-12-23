import type { Locale } from '../../../shared/kernel/locale.ts';
import type { Actor, StaffRole } from '../../../shared/kernel/permissions/index.ts';

/** A staff member as the sign-in rules see them. Secrets never come into the domain. */
export type StaffAccount = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly locale: Locale;
  readonly isActive: boolean;
  readonly twoFactorEnabled: boolean;
  /** Raised to forget every browser the member used (a password reset, turning them off). */
  readonly deviceEpoch: number;
  readonly version: number;
  readonly createdAt: Date;
  readonly isSample: boolean;
};

export const toActor = (staff: StaffAccount): Actor => ({ id: staff.id, role: staff.role });

/** Emails are compared without case or surrounding spaces, so one person has one account. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Sample rows (seed data) are never real people: they get no set-password link and no email. */
export const mayGetPasswordLink = (staff: StaffAccount) => staff.isActive && !staff.isSample;
