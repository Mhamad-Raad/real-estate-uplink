import { type TourWrite, tourGraphProblems } from '@uplink/contracts';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { StaffAction } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import {
  editDraft,
  ensureVersion,
  hide,
  publish,
  type Tour,
  tourSnapshot,
} from '../domain/tour.ts';
import { allowedHouse, type TourDependencies } from './tour-access.ts';
import { removeUnusedRooms } from './unused-rooms.ts';

/** The tour staff work on; null when the house has none yet. */
export const createGetTour =
  ({ tours, listings }: Pick<TourDependencies, 'tours' | 'listings'>) =>
  async (context: StaffContext, listingId: string): Promise<Tour | null> => {
    allowedHouse(context, 'dashboard.view', await listings.find(listingId));
    return tours.findByListing(listingId);
  };

type TourTarget = { readonly listingId: string; readonly version: number };
type TourChange = {
  /** What the member must be allowed to do. */
  readonly needs: StaffAction;
  readonly auditAction: string;
  /** The tour as it was when nothing has to change. */
  readonly change: (tour: Tour) => Tour;
};

/** One write to a tour: house lock, permission, version, change, clean-up and audit together. */
const writeTour = (
  dependencies: TourDependencies,
  context: StaffContext,
  { listingId, version }: TourTarget,
  { needs, auditAction, change }: TourChange,
): Promise<Tour> =>
  dependencies.transactions.run(async () => {
    const { tours, imports, listings, audit } = dependencies;
    allowedHouse(context, needs, await listings.lockForMedia(listingId));
    const before = await tours.findByListing(listingId);
    if (before === null) throw new NotFoundError('tour');
    ensureVersion(before, version);
    const changed = change(before);
    if (changed === before) return before;
    const saved = await tours.save(changed);
    const tourImport = await imports.findByListing(listingId);
    await removeUnusedRooms(dependencies, listingId, { before, tour: saved, tourImport });
    await audit.recordStaffWrite(context, {
      action: auditAction,
      entity: 'tour',
      entityId: saved.id,
      before: tourSnapshot(before),
      after: tourSnapshot(saved),
    });
    return saved;
  });

export type SaveTourInput = TourTarget & { readonly tour: TourWrite };

/** Saves the draft; what customers see stays as it was published. */
export const createSaveTour =
  (dependencies: TourDependencies) => (context: StaffContext, input: SaveTourInput) => {
    // The images sent back are not read: each room keeps its own.
    const scenes = input.tour.scenes.map(({ id, name, floor, initialView, links, hotspots }) => ({
      id,
      name,
      floor,
      initialView,
      links,
      hotspots,
    }));
    const { startSceneId } = input.tour;
    return writeTour(dependencies, context, input, {
      needs: 'tour.build',
      auditAction: 'tour.save',
      change: (tour) => editDraft(tour, { startSceneId, scenes }),
    });
  };

export type ChangeTourStatusInput = TourTarget & { readonly status: 'draft' | 'published' };

const statusChange = (status: ChangeTourStatusInput['status'], now: Date): TourChange => {
  const needs = 'listing.publish';
  switch (status) {
    case 'published':
      return {
        needs,
        auditAction: 'tour.publish',
        change: (tour) => publish(tour, tourGraphProblems(tour).length === 0, now),
      };
    case 'draft':
      return {
        needs,
        auditAction: 'tour.hide',
        change: (tour) => (tour.published === null ? tour : hide(tour)),
      };
    default:
      return assertNever(status);
  }
};

/** Shows customers the draft as it is now, or hides the tour from them. */
export const createChangeTourStatus =
  (dependencies: TourDependencies & { readonly clock: Clock }) =>
  (context: StaffContext, input: ChangeTourStatusInput) =>
    writeTour(dependencies, context, input, statusChange(input.status, dependencies.clock.now()));
