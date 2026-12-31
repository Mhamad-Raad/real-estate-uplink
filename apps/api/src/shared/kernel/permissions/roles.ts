import { staffRoleSchema, type StaffRole } from '@uplink/contracts';

export type { StaffRole };
export const STAFF_ROLES: readonly StaffRole[] = staffRoleSchema.options;

/** Everything staff can do, one entry per row of the role table in PLAN §7. */
export const STAFF_ACTIONS = [
  'dashboard.view',
  'referenceData.view',
  'listing.create',
  'listing.edit',
  'listing.setPrices',
  'listing.assignPhotographer',
  'listing.publish',
  'listing.archive',
  'listing.viewPrivate',
  'media.upload',
  'tour.build',
  'submission.manage',
  'lead.manage',
  'homeSection.manage',
  'listing.feature',
  'area.manage',
  'setting.manage',
  'staff.manage',
] as const;
export type StaffAction = (typeof STAFF_ACTIONS)[number];

/** A signed-in staff member, as the use cases see them. */
export type Actor = { readonly id: string; readonly role: StaffRole };

/**
 * What an action is done to. `assigneeId` is the photographer a house is assigned to; photographers
 * only work on houses assigned to them.
 */
export type Resource = { readonly assigneeId: string | null };
