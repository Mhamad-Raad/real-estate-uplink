import {
  filterProblems,
  homeSectionWriteSchema,
  type HomeSectionType,
  type HomeSectionWrite,
  MAX_SECTION_ITEMS,
  type SavedFilter,
  type StaffHomeSection,
} from '@uplink/contracts';

export const DEFAULT_MAX_ITEMS = 10;
const NEW_FILTER: SavedFilter = { sort: 'newest' };

export const newSection = (): HomeSectionWrite => ({
  type: 'latest',
  layout: 'carousel',
  title: { ckb: '' },
  cityId: null,
  itemIds: [],
  filter: null,
  maxItems: DEFAULT_MAX_ITEMS,
  isActive: true,
});

/** The parts of a stored section that are written back. */
export const writableSection = (section: StaffHomeSection): HomeSectionWrite => ({
  type: section.type,
  layout: section.layout,
  title: section.title,
  cityId: section.cityId,
  itemIds: section.itemIds,
  filter: section.filter,
  maxItems: section.maxItems,
  isActive: section.isActive,
});

/** The same values give the same text, whatever order they were set in; an unset one is left out. */
const textOf = (section: HomeSectionWrite) =>
  JSON.stringify(section, (_, value: unknown) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );

export const isSameSection = (a: HomeSectionWrite, b: HomeSectionWrite) => textOf(a) === textOf(b);

/**
 * Changing what a section shows keeps only what the new kind uses: houses for hand-picked, a
 * filter for a saved search. Switching away from hand-picked clears its houses, so a saved search
 * never sends a hidden list.
 */
export const withType = (section: HomeSectionWrite, type: HomeSectionType): HomeSectionWrite => ({
  ...section,
  type,
  itemIds: type === 'manual' ? section.itemIds : [],
  filter: type === 'saved_filter' ? (section.filter ?? NEW_FILTER) : null,
});

export type HouseProblem = 'alreadyIn' | 'full';

export const addHouse = (
  section: HomeSectionWrite,
  id: string,
): HomeSectionWrite | HouseProblem => {
  if (section.itemIds.includes(id)) return 'alreadyIn';
  if (section.itemIds.length >= MAX_SECTION_ITEMS) return 'full';
  return { ...section, itemIds: [...section.itemIds, id] };
};

/** Conditions that only fit with another one, and that this form does not show. */
const DEPENDENT_KEYS = [
  'payment',
  'downPaymentMaxUsdCents',
  'monthlyMaxUsdCents',
  'rentPeriod',
] as const satisfies readonly (keyof SavedFilter)[];

/** Takes out hidden conditions that no longer fit; a payment plan's amounts go with the plan. */
const withoutMisfits = (filter: SavedFilter): SavedFilter => {
  const misfits = new Set(filterProblems(filter).map(({ path }) => path[0]));
  const dropped = DEPENDENT_KEYS.filter((dependent) => misfits.has(dependent));
  if (dropped.length === 0) return filter;
  return withoutMisfits(
    dropped.reduce<SavedFilter>((kept, gone) => ({ ...kept, [gone]: undefined }), filter),
  );
};

/**
 * Sets one filter value; `undefined` takes the condition out (it is not sent), so a search never
 * keeps an empty one. A condition the form cannot show is taken out once it no longer fits (a
 * payment plan after switching to rent), or the search could never be saved again.
 */
export const withFilter = <Key extends keyof SavedFilter>(
  filter: SavedFilter,
  key: Key,
  value: SavedFilter[Key],
): SavedFilter => withoutMisfits({ ...filter, [key]: value });

export type SectionProblem = 'missingTitle' | 'noItems' | 'invalid';

/** What stops the section from being saved, in the words the form shows. */
export const sectionProblems = (section: HomeSectionWrite): SectionProblem[] => {
  const result = homeSectionWriteSchema.safeParse(section);
  if (result.success) return [];
  const problems = new Set(
    result.error.issues.map(({ path }): SectionProblem => {
      if (path[0] === 'title') return 'missingTitle';
      if (path[0] === 'itemIds') return 'noItems';
      return 'invalid';
    }),
  );
  return [...problems];
};
