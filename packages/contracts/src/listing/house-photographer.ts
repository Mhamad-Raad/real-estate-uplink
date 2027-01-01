import { z } from 'zod';
import { idSchema, versionSchema } from '../shared/ids.ts';
import { lineSchema } from '../shared/text.ts';

/** Staff give a house to a photographer, or to nobody, with the version they read. */
export const assignPhotographerRequestSchema = z.strictObject({
  version: versionSchema,
  photographerId: idSchema.nullable(),
});

/**
 * Who a house can go to: names only, never the rest of the team list. Only the house's own
 * photographer can be unavailable: switched off, or in another role since.
 */
export const housePhotographerSchema = z.strictObject({
  id: idSchema,
  name: lineSchema(100),
  isAvailable: z.boolean(),
});
export const housePhotographersSchema = z.array(housePhotographerSchema);

export type AssignPhotographerRequest = z.infer<typeof assignPhotographerRequestSchema>;
export type HousePhotographer = z.infer<typeof housePhotographerSchema>;
