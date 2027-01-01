import { z } from 'zod';
import { idSchema, instantSchema, versionSchema } from '../shared/ids.ts';
import { type Locale, i18nLineSchema, i18nParagraphSchema, pickText } from '../shared/text.ts';
import { tourDraftProblems, tourGraphProblems } from './tour-graph.ts';
import {
  TOUR_LIMITS,
  type Tour,
  sceneIdSchema,
  sceneTilesSchema,
  tourItemIdSchema,
  viewDirectionSchema,
} from './tour.ts';

/** Whether customers see a tour of the house: `published` stays so while its draft is changed. */
export const tourStatusSchema = z.enum(['draft', 'published']);

const nameSchema = i18nLineSchema(TOUR_LIMITS.nameLength);

/** A tour as staff build it: names in every language, floors, and info point text. */
export const staffTourSceneSchema = z.strictObject({
  id: sceneIdSchema,
  name: nameSchema,
  floor: z.int().min(-3).max(100),
  initialView: viewDirectionSchema,
  tiles: sceneTilesSchema,
  links: z
    .array(viewDirectionSchema.extend({ to: sceneIdSchema }).strict())
    .max(TOUR_LIMITS.linksPerScene),
  hotspots: z
    .array(
      viewDirectionSchema
        .extend({
          id: tourItemIdSchema,
          title: nameSchema,
          body: i18nParagraphSchema(500).optional(),
        })
        .strict(),
    )
    .max(TOUR_LIMITS.hotspotsPerScene),
});

const tourWriteShape = {
  startSceneId: sceneIdSchema,
  scenes: z.array(staffTourSceneSchema).min(1).max(TOUR_LIMITS.scenes),
};

type TourGraphInput = Parameters<typeof tourGraphProblems>[0];

const refuse =
  (problemsOf: (tour: TourGraphInput) => string[]) =>
  (tour: TourGraphInput, context: z.RefinementCtx) => {
    for (const message of problemsOf(tour)) {
      context.addIssue({ code: 'custom', message, input: tour });
    }
  };

/** A draft as staff save it. It may have rooms no door leads to; publishing refuses those. */
export const tourWriteSchema = z
  .strictObject(tourWriteShape)
  .superRefine(refuse(tourDraftProblems));

/** A tour that is shown as it is written, without publishing: every room can be reached too. */
export const walkableTourSchema = z
  .strictObject(tourWriteShape)
  .superRefine(refuse(tourGraphProblems));

/**
 * The tour staff work on: its draft. Saves and imports change only this; customers keep what was
 * published last until the draft is published over it. A draft may have problems still, such as a
 * room no door leads to in the folder it came from; it is fixed before it is published.
 */
export const staffTourSchema = z.strictObject({
  ...tourWriteShape,
  id: idSchema,
  listingId: idSchema,
  status: tourStatusSchema,
  /** `published`, but customers see an earlier version than this one. Always false for a draft. */
  hasUnpublishedChanges: z.boolean(),
  version: versionSchema,
  publishedAt: instantSchema.nullable(),
  updatedAt: instantSchema,
});

/** The API keeps each room's own images: the `tiles` sent back are not read. */
export const saveTourRequestSchema = z.strictObject({
  version: versionSchema,
  tour: tourWriteSchema,
});

/**
 * `published` shows customers the draft at this version, also over an earlier published one;
 * `draft` hides the tour from them.
 */
export const changeTourStatusRequestSchema = z.strictObject({
  version: versionSchema,
  status: tourStatusSchema,
});

export type TourStatus = z.infer<typeof tourStatusSchema>;
export type ChangeTourStatusRequest = z.infer<typeof changeTourStatusRequestSchema>;
export type StaffTourScene = z.infer<typeof staffTourSceneSchema>;
export type TourWrite = z.infer<typeof tourWriteSchema>;
export type StaffTour = z.infer<typeof staffTourSchema>;
export type SaveTourRequest = z.infer<typeof saveTourRequestSchema>;

/** The tour the viewer gets, with every name in the customer's language. */
export const localizeTour = ({ startSceneId, scenes }: TourWrite, locale: Locale): Tour => ({
  startSceneId,
  scenes: scenes.map((scene) => ({
    id: scene.id,
    name: pickText(scene.name, locale),
    initialView: scene.initialView,
    tiles: scene.tiles,
    links: scene.links,
    hotspots: scene.hotspots.map(({ id, yaw, pitch, title }) => ({
      id,
      yaw,
      pitch,
      title: pickText(title, locale),
    })),
  })),
});
