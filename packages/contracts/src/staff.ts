import { z } from 'zod';
import {
  leadStatusSchema,
  listingStatusSchema,
  staffRoleSchema,
  submissionStatusSchema,
} from './shared/enums.ts';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { lineSchema } from './shared/text.ts';

/** A member of the Uplink team, as the Team screen shows them. */
export const staffMemberSchema = z.strictObject({
  id: idSchema,
  name: lineSchema(100),
  email: z.email().max(254),
  role: staffRoleSchema,
  isActive: z.boolean(),
  hasTotp: z.boolean(),
  lastActiveAt: instantSchema.nullable(),
  version: versionSchema,
  createdAt: instantSchema,
  isSample: z.boolean(),
});

export const inviteStaffRequestSchema = z.strictObject({
  name: lineSchema(100),
  email: z.email().max(254),
  role: staffRoleSchema,
});

export const updateStaffRequestSchema = z.strictObject({
  version: versionSchema,
  role: staffRoleSchema,
  isActive: z.boolean(),
});

/** What can be done to what, for the activity log. */
export const activityActionSchema = z.enum([
  'create',
  'update',
  'delete',
  'change_status',
  'change_price',
  'assign',
  'publish',
  'sign_in',
]);
export const activityEntitySchema = z.enum([
  'listing',
  'tour',
  'submission',
  'lead',
  'home_section',
  'area',
  'staff',
  'settings',
]);

const changeValueSchema = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);

/** One line of the activity log: who did what to which record, and what changed. */
export const activityEntrySchema = z.strictObject({
  id: idSchema,
  actor: z.strictObject({ id: idSchema, name: lineSchema(100) }),
  action: activityActionSchema,
  entity: activityEntitySchema,
  entityId: idSchema,
  /** The code or name people know the record by, such as UPL-0012. */
  entityLabel: lineSchema(120),
  changes: z
    .array(
      z.strictObject({
        field: lineSchema(60),
        before: changeValueSchema,
        after: changeValueSchema,
      }),
    )
    .max(50),
  at: instantSchema,
  isSample: z.boolean(),
});

export const activityQuerySchema = z.strictObject({
  entity: activityEntitySchema.optional(),
  entityId: idSchema.optional(),
  actorId: idSchema.optional(),
});

/** How many days the Overview's daily numbers cover. */
export const OVERVIEW_DAYS = 14;
const dayCountSchema = z.strictObject({ day: z.iso.date(), count: z.int().min(0) });

/** The numbers on the dashboard's Overview. */
export const overviewSchema = z.strictObject({
  listings: z.record(listingStatusSchema, z.int().min(0)),
  leads: z.record(leadStatusSchema, z.int().min(0)),
  submissions: z.record(submissionStatusSchema, z.int().min(0)),
  /** Leads per day for the last 14 days, oldest first; days in Asia/Baghdad. */
  leadsPerDay: z.array(dayCountSchema).max(OVERVIEW_DAYS),
  /** House page views per day, the same 14 days. */
  viewsPerDay: z.array(dayCountSchema).max(OVERVIEW_DAYS),
});

export type StaffMember = z.infer<typeof staffMemberSchema>;
export type InviteStaffRequest = z.infer<typeof inviteStaffRequestSchema>;
export type UpdateStaffRequest = z.infer<typeof updateStaffRequestSchema>;
export type ActivityAction = z.infer<typeof activityActionSchema>;
export type ActivityEntity = z.infer<typeof activityEntitySchema>;
export type ActivityEntry = z.infer<typeof activityEntrySchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
export type Overview = z.infer<typeof overviewSchema>;

type OwnerFacts = Pick<StaffMember, 'id' | 'role' | 'isActive' | 'isSample'>;

/**
 * Whether the team keeps an active owner through this change, so no one locks the team out of its
 * own settings. A change that takes no owner away is always fine. Sample rows are not owners
 * anyone signs in as, so beside real members they never count; a team made only of samples
 * follows the same rule among themselves. The API domain enforces it.
 */
export const keepsAnOwner = (
  team: readonly OwnerFacts[],
  id: string,
  change: Pick<UpdateStaffRequest, 'role' | 'isActive'>,
): boolean => {
  const isSampleTeam = team.every(({ isSample }) => isSample);
  const owners = team.filter(
    ({ role, isActive, isSample }) => role === 'owner' && isActive && (isSampleTeam || !isSample),
  );
  const staysOwner = change.role === 'owner' && change.isActive;
  return staysOwner || !owners.some((owner) => owner.id === id) || owners.length > 1;
};
