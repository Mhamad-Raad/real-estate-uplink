import { z } from 'zod';
import { savedFilterSchema } from './listing/filters.ts';
import { listingCardSchema } from './listing/listing-public.ts';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { i18nLineSchema } from './shared/text.ts';

export const MAX_SECTION_ITEMS = 30;

/**
 * Where a section's houses come from: hand-picked, featured (by rank, until their end date), the
 * hottest, the newest, or a saved search.
 */
export const homeSectionTypeSchema = z.enum([
  'manual',
  'featured',
  'hot',
  'latest',
  'saved_filter',
]);
/** How the app lays a section out (DESIGN §3.4). */
export const homeSectionLayoutSchema = z.enum(['carousel', 'ranked_row', 'list']);

const homeSectionWriteShape = {
  type: homeSectionTypeSchema,
  layout: homeSectionLayoutSchema,
  title: i18nLineSchema(60),
  /** The city it shows on, or null for every city. */
  cityId: idSchema.nullable(),
  /** Hand-picked listings, in order; only for `manual`. */
  itemIds: z.array(idSchema).max(MAX_SECTION_ITEMS),
  /** Only for `saved_filter`. */
  filter: savedFilterSchema.nullable(),
  maxItems: z.int().min(1).max(MAX_SECTION_ITEMS),
  isActive: z.boolean(),
};

type SectionRulesInput = {
  readonly type: z.infer<typeof homeSectionTypeSchema>;
  readonly itemIds: readonly string[];
  readonly filter: unknown;
};

const sectionRules = (section: SectionRulesInput, context: z.RefinementCtx) => {
  const issue = (path: string, message: string) => {
    context.addIssue({ code: 'custom', path: [path], message, input: section });
  };
  if (section.type === 'manual' && section.itemIds.length === 0) {
    issue('itemIds', 'A hand-picked section needs at least one house.');
  }
  if (section.type !== 'manual' && section.itemIds.length > 0) {
    issue('itemIds', 'Only hand-picked sections list houses.');
  }
  if ((section.type === 'saved_filter') !== (section.filter !== null)) {
    issue('filter', 'Saved-search sections, and only they, have a filter.');
  }
};

export const homeSectionWriteSchema = z
  .strictObject(homeSectionWriteShape)
  .superRefine(sectionRules);

export const staffHomeSectionSchema = z
  .strictObject({
    ...homeSectionWriteShape,
    id: idSchema,
    sortOrder: z.int().min(0),
    version: versionSchema,
    updatedAt: instantSchema,
  })
  .superRefine(sectionRules);

/** A new section has no version yet. */
export const saveHomeSectionRequestSchema = z.strictObject({
  version: versionSchema.optional(),
  section: homeSectionWriteSchema,
});

/** The new order of every section, by id. */
export const reorderHomeSectionsRequestSchema = z.strictObject({
  ids: z.array(idSchema).min(1).max(50),
});

/** Home as the app gets it: the sections for one city, each with its houses filled in. */
export const homeSchema = z.strictObject({
  cityId: idSchema,
  sections: z.array(
    z.strictObject({
      id: idSchema,
      type: homeSectionTypeSchema,
      layout: homeSectionLayoutSchema,
      title: i18nLineSchema(60),
      items: z.array(listingCardSchema).max(MAX_SECTION_ITEMS),
    }),
  ),
});

export type HomeSectionType = z.infer<typeof homeSectionTypeSchema>;
export type HomeSectionLayout = z.infer<typeof homeSectionLayoutSchema>;
export type HomeSectionWrite = z.infer<typeof homeSectionWriteSchema>;
export type StaffHomeSection = z.infer<typeof staffHomeSectionSchema>;
export type SaveHomeSectionRequest = z.infer<typeof saveHomeSectionRequestSchema>;
export type ReorderHomeSectionsRequest = z.infer<typeof reorderHomeSectionsRequestSchema>;
export type Home = z.infer<typeof homeSchema>;
