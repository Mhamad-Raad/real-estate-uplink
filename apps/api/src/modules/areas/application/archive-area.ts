import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { type Area, auditSnapshot } from '../domain/area.ts';
import { archiveChange, ensureVersion } from '../domain/area-rules.ts';
import type { AreaRepository, OfferedCities } from './ports.ts';

export type ArchiveAreaDependencies = {
  readonly areas: AreaRepository;
  readonly offeredCities: OfferedCities;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
};

export type ArchiveAreaInput = {
  readonly id: string;
  readonly version: number;
  readonly archived: boolean;
};

/** Locks in the order every area write uses: the area, its parent, then the cities on offer. */
const factsFor = async (
  { areas, offeredCities }: ArchiveAreaDependencies,
  area: Area,
  archived: boolean,
) => {
  const parent =
    area.parentId === null
      ? null
      : ((await areas.findById(area.parentId, { lock: true })) ?? undefined);
  return {
    area,
    archived,
    parent,
    hasActiveChildren: archived && (await areas.hasChildren(area.id, { activeOnly: true })),
    isOffered: archived && (await offeredCities.isOffered(area.id, { lock: true })),
  };
};

/** Archives an area or brings it back. Asking for the state it is already in changes nothing. */
export const createSetAreaArchived =
  (dependencies: ArchiveAreaDependencies) =>
  async (context: StaffContext, { id, version, archived }: ArchiveAreaInput): Promise<Area> => {
    ensureCan(context.actor, 'area.manage');
    const { areas, audit, transactions, clock } = dependencies;
    return transactions.run(async () => {
      const current = await areas.findById(id, { lock: true });
      if (current === null) throw new NotFoundError('area');
      ensureVersion(current, version);
      if ((current.archivedAt !== null) === archived) return current;
      const archivedAt = archiveChange(
        await factsFor(dependencies, current, archived),
        clock.now(),
      );
      const updated = await areas.setArchivedAt(id, version, archivedAt);
      if (updated === null) throw new VersionConflictError('area');
      await audit.recordStaffWrite(context, {
        action: archived ? 'area.archive' : 'area.restore',
        entity: 'area',
        entityId: id,
        before: auditSnapshot(current),
        after: auditSnapshot(updated),
      });
      return updated;
    });
  };
