import { ForbiddenError } from '../errors.ts';
import type { Actor, Resource, StaffAction, StaffRole } from './roles.ts';

const MANAGERS: readonly StaffRole[] = ['owner', 'admin'];
const EDITORS: readonly StaffRole[] = [...MANAGERS, 'agent'];

const EVERYONE: readonly StaffRole[] = [...EDITORS, 'photographer', 'viewer'];

const ALLOWED: Readonly<Record<StaffAction, readonly StaffRole[]>> = {
  'dashboard.view': EVERYONE,
  'referenceData.view': EVERYONE,
  'listing.create': EDITORS,
  'listing.edit': EDITORS,
  'listing.setPrices': EDITORS,
  'listing.assignPhotographer': EDITORS,
  'listing.publish': MANAGERS,
  'listing.archive': MANAGERS,
  // The owner's name and phone and the internal notes: for those who handle the deal.
  'listing.viewPrivate': EDITORS,
  'media.upload': [...EDITORS, 'photographer'],
  'tour.build': [...EDITORS, 'photographer'],
  'submission.manage': EDITORS,
  'lead.manage': EDITORS,
  'homeSection.manage': MANAGERS,
  'listing.feature': MANAGERS,
  'area.manage': MANAGERS,
  'setting.manage': MANAGERS,
  'staff.manage': ['owner'],
};

const isOwnTask = (actor: Actor, resource: Resource | undefined) =>
  resource?.assigneeId === actor.id;

/**
 * Reference data (areas, settings) belongs to no task: every role reads it, photographers too, to
 * name the place of the house they shoot. Areas are public anyway.
 */
const UNSCOPED: ReadonlySet<StaffAction> = new Set(['referenceData.view']);

/**
 * Whether `actor` may do `action`. Photographers only see and work on houses assigned to them, so
 * for them the resource is required; a list use case passes `{ assigneeId: actor.id }` when it
 * shows only their tasks.
 */
export const can = (actor: Actor, action: StaffAction, resource?: Resource): boolean => {
  if (!ALLOWED[action].includes(actor.role)) return false;
  return actor.role === 'photographer' && !UNSCOPED.has(action) ? isOwnTask(actor, resource) : true;
};

/** Throws `ForbiddenError` when `can` says no. Use cases call it before doing anything. */
export const ensureCan = (actor: Actor, action: StaffAction, resource?: Resource): void => {
  if (!can(actor, action, resource)) throw new ForbiddenError(action);
};

/** Which houses a list may show. */
export type ViewScope =
  { readonly kind: 'all' } | { readonly kind: 'assignedTo'; readonly staffId: string };

/**
 * The houses `actor` may see in a list. List repositories take this as an argument, so a use case
 * cannot forget to keep photographers to their own tasks.
 */
export const viewScope = (actor: Actor): ViewScope => {
  if (actor.role === 'photographer') return { kind: 'assignedTo', staffId: actor.id };
  ensureCan(actor, 'dashboard.view');
  return { kind: 'all' };
};
