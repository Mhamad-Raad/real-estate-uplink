import { z } from 'zod';
import { idSchema } from '../shared/ids.ts';

export const PHOTO_LIMITS = { perListing: 40, variants: 8, urlLength: 512 } as const;

/** Public media is served over https from the media host, as printable ASCII. */
export const httpsUrlSchema = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .max(PHOTO_LIMITS.urlLength)
  .regex(/^[!#-[\]-~]+$/, { error: 'Media URLs are printable ASCII without quotes.' });

/** One size of a photo; apps pick the smallest one that fills the screen. */
export const photoVariantSchema = z.strictObject({
  width: z.int().min(1).max(8192),
  url: httpsUrlSchema,
});

export const photoSchema = z.strictObject({
  id: idSchema,
  width: z.int().min(1).max(16_384),
  height: z.int().min(1).max(16_384),
  /** A tiny blurred preview (thumbhash) shown while the photo loads. */
  placeholder: z
    .string()
    .regex(/^[A-Za-z0-9+/=]{1,64}$/)
    .nullable(),
  variants: z
    .array(photoVariantSchema)
    .min(1)
    .max(PHOTO_LIMITS.variants)
    .refine(
      (variants) =>
        variants.every((variant, i) => i === 0 || variant.width > (variants[i - 1]?.width ?? 0)),
      { error: 'Variants go from the smallest width to the largest.' },
    ),
});

export type Photo = z.infer<typeof photoSchema>;
