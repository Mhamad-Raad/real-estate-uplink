import {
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

/**
 * Changing what a section shows keeps only what the new kind uses: houses for hand-picked, a
 * filter for a saved search. The houses picked so far stay if it goes back to hand-picked.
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

export const moveItem = <T>(items: readonly T[], from: number, to: number): T[] => {
  const moved = items[from];
  if (moved === undefined || to < 0 || to >= items.length || from === to) return [...items];
  const rest = items.filter((_, index) => index !== from);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
};

/**
 * Sets one filter value; `undefined` takes the condition out (it is not sent), so a search never
 * keeps an empty one.
 */
export const withFilter = <Key extends keyof SavedFilter>(
  filter: SavedFilter,
  key: Key,
  value: SavedFilter[Key],
): SavedFilter => ({ ...filter, [key]: value });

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
