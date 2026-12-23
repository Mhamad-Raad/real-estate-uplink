import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { type Area, type AreaFields, auditSnapshot } from '../domain/area.ts';
import {
  ensurePlacement,
  ensureUpdateAllowed,
  ensureVersion,
  type ParentLookup,
} from '../domain/area-rules.ts';
import type { AreaRepository, AreaUsage, OfferedCities } from './ports.ts';
import { withSearchText } from './search-text.ts';

export type SaveAreaDependencies = {
  readonly areas: AreaRepository;
  readonly offeredCities: OfferedCities;
  readonly usage: AreaUsage;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
};

/** The parent, locked so it cannot be archived while an area is put inside it. */
const parentOf = async (areas: AreaRepository, fields: AreaFields): Promise<ParentLookup> => {
  if (fields.parentId === null) return null;
  return (await areas.findById(fields.parentId, { lock: true })) ?? undefined;
};

export const createCreateArea =
  ({ areas, audit, transactions }: SaveAreaDependencies) =>
  async (context: StaffContext, fields: AreaFields): Promise<Area> => {
    ensureCan(context.actor, 'area.manage');
    return transactions.run(async () => {
      ensurePlacement(fields, await parentOf(areas, fields));
      const created = await areas.insert(withSearchText(fields));
      await audit.recordStaffWrite(context, {
        action: 'area.create',
        entity: 'area',
        entityId: created.id,
        before: null,
        after: auditSnapshot(created),
      });
      return created;
    });
  };

export type UpdateAreaInput = {
  readonly id: string;
  readonly version: number;
  readonly fields: AreaFields;
};

export const createUpdateArea =
  ({ areas, offeredCities, usage, audit, transactions }: SaveAreaDependencies) =>
  async (context: StaffContext, { id, version, fields }: UpdateAreaInput): Promise<Area> => {
    ensureCan(context.actor, 'area.manage');
    return transactions.run(async () => {
      const current = await areas.findById(id, { lock: true });
      if (current === null) throw new NotFoundError('area');
      ensureVersion(current, version);
      ensurePlacement(fields, await parentOf(areas, fields), current.archivedAt !== null);
      ensureUpdateAllowed({
        current,
        next: fields,
        hasChildren: await areas.hasChildren(id, { activeOnly: false }),
        isInUse: fields.kind !== current.kind && (await usage.isInUse(id)),
        isOffered: await offeredCities.isOffered(id, { lock: true }),
      });
      const updated = await areas.update(id, version, withSearchText(fields));
      if (updated === null) throw new VersionConflictError('area');
      await audit.recordStaffWrite(context, {
        action: 'area.update',
        entity: 'area',
        entityId: id,
        before: auditSnapshot(current),
        after: auditSnapshot(updated),
      });
      return updated;
    });
  };
