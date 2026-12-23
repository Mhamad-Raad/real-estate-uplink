import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { type Area, type AreaFields, PARENT_KIND } from './area.ts';
import { AreaRuleError } from './area-errors.ts';

/** The parent as the rules need it: null when the area has none, undefined when it was not found. */
export type ParentLookup = Pick<Area, 'id' | 'kind' | 'archivedAt'> | null | undefined;

/** Staff write the version they read; anything else means someone changed it since. */
export const ensureVersion = (area: Pick<Area, 'version'>, version: number) => {
  if (area.version !== version) throw new VersionConflictError('area');
};

/**
 * An area sits in a parent of the kind above it; an active area only in an active parent. A city
 * may have a map view; other kinds may not. An area never sits in itself, which the kinds rule out.
 */
export const ensurePlacement = (fields: AreaFields, parent: ParentLookup, isArchived = false) => {
  if (parent === undefined) throw new AreaRuleError('parent_missing');
  if ((parent?.kind ?? null) !== PARENT_KIND[fields.kind]) throw new AreaRuleError('parent_kind');
  if (!isArchived && parent?.archivedAt) throw new AreaRuleError('parent_archived');
  if (fields.mapView !== null && fields.kind !== 'city') {
    throw new AreaRuleError('map_view_city_only');
  }
};

/** Whether a city has what the app needs to offer it: a centre and a map view. */
export const isReadyToOffer = (area: Pick<Area, 'kind' | 'archivedAt' | 'centroid' | 'mapView'>) =>
  area.kind === 'city' &&
  area.archivedAt === null &&
  area.centroid !== null &&
  area.mapView !== null;

export type UpdateFacts = {
  readonly current: Area;
  readonly next: AreaFields;
  readonly hasChildren: boolean;
  /** The city is in the settings' cities on offer. */
  readonly isOffered: boolean;
};

/** An area with areas inside keeps its kind, and a city on offer stays ready to offer. */
export const ensureUpdateAllowed = ({ current, next, hasChildren, isOffered }: UpdateFacts) => {
  if (hasChildren && next.kind !== current.kind) throw new AreaRuleError('kind_locked');
  if (isOffered && !isReadyToOffer({ ...next, archivedAt: null })) {
    throw new AreaRuleError('offered_city');
  }
};

export type ArchiveFacts = {
  readonly area: Area;
  readonly archived: boolean;
  readonly hasActiveChildren: boolean;
  readonly isOffered: boolean;
  readonly parent: ParentLookup;
};

/**
 * An area is archived once nothing active sits inside it and the app no longer offers it, and is
 * brought back only inside an active parent. Returns when it was archived after the change.
 */
export const archiveChange = (facts: ArchiveFacts, now: Date): Date | null => {
  const { area, archived } = facts;
  if (!archived) {
    if (facts.parent === undefined) throw new AreaRuleError('parent_missing');
    if (facts.parent?.archivedAt) throw new AreaRuleError('parent_archived');
    return null;
  }
  if (facts.hasActiveChildren) throw new AreaRuleError('has_active_children');
  if (facts.isOffered) throw new AreaRuleError('offered_city');
  return area.archivedAt ?? now;
};
