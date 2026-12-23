import {
  AREA_NAME_LENGTH,
  type AreaKind,
  type AreaWrite,
  areaWriteSchema,
  type Locale,
  MAX_AREA_ALIASES,
  pickText,
  type StaffArea,
} from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';

/**
 * What each kind sits inside: a governorate at the top, a city in a governorate, a neighbourhood
 * in a city. The API holds the same rule.
 */
export const PARENT_KIND: Readonly<Record<AreaKind, AreaKind | null>> = {
  governorate: null,
  city: 'governorate',
  neighborhood: 'city',
};

export const CHILD_KIND: Readonly<Record<AreaKind, AreaKind | null>> = {
  governorate: 'city',
  city: 'neighborhood',
  neighborhood: null,
};

export type AreaNode = {
  readonly area: StaffArea;
  readonly name: string;
  readonly children: readonly AreaNode[];
};

const matches = (area: StaffArea, query: string) =>
  [area.name.ckb, area.name.ar, area.name.en, ...area.aliases].some(
    (text) => text !== undefined && normalizeSearchText(text).includes(query),
  );

/**
 * The areas as a tree, sorted by name in the page's language. With a search, only matching areas
 * and the parents that lead to them stay.
 */
export const areaTree = (areas: readonly StaffArea[], locale: Locale, search = ''): AreaNode[] => {
  const query = normalizeSearchText(search.trim());
  const build = (parentId: string | null): AreaNode[] =>
    areas
      .filter((area) => area.parentId === parentId)
      .map((area) => ({ area, name: pickText(area.name, locale), children: build(area.id) }))
      .filter((node) => query === '' || matches(node.area, query) || node.children.length > 0)
      .toSorted((a, b) => a.name.localeCompare(b.name, locale));
  return build(null);
};

/**
 * The areas a new or moved area of this kind can sit in: active ones, and `keepId`, the parent the
 * area has now, even when that one was archived.
 */
export const parentChoices = (
  areas: readonly StaffArea[],
  kind: AreaKind,
  keepId: string | null = null,
) =>
  areas.filter(
    (area) => area.kind === PARENT_KIND[kind] && (area.archivedAt === null || area.id === keepId),
  );

/** Other spellings typed one per line: trimmed, blank lines and repeats dropped. */
export const aliasesOf = (typed: string) => [
  ...new Set(
    typed
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== ''),
  ),
];

export type AreaProblem =
  'missingName' | 'tooManyAliases' | 'aliasTooLong' | 'noParent' | 'invalid';

/** What stops the area from being saved, in the words the form shows. */
export const areaProblems = (area: AreaWrite): AreaProblem[] => {
  const problems = new Set<AreaProblem>();
  if (area.name.ckb.trim() === '') problems.add('missingName');
  if (area.aliases.length > MAX_AREA_ALIASES) problems.add('tooManyAliases');
  if (area.aliases.some((alias) => alias.length > AREA_NAME_LENGTH)) problems.add('aliasTooLong');
  if ((PARENT_KIND[area.kind] === null) !== (area.parentId === null)) problems.add('noParent');
  if (problems.size === 0 && !areaWriteSchema.safeParse(area).success) problems.add('invalid');
  return [...problems];
};

export const newArea = (kind: AreaKind, parentId: string | null): AreaWrite => ({
  kind,
  parentId,
  name: { ckb: '' },
  aliases: [],
  centroid: null,
  mapView: null,
});

export const writableArea = (area: StaffArea): AreaWrite => ({
  kind: area.kind,
  parentId: area.parentId,
  name: area.name,
  aliases: area.aliases,
  centroid: area.centroid,
  mapView: area.mapView,
});
