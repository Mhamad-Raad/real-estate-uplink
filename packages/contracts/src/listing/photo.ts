import { z } from 'zod';
import { idSchema } from '../shared/ids.ts';
import { mediaUrlParts, mediaUrlSchema } from '../shared/media-url.ts';

export const PHOTO_LIMITS = { perListing: 40, variants: 8, urlLength: 512 } as const;

/** On servers photos come from the media domain, never from a bare address. */
const isDomainOrLocal = (url: string) => {
  const parts = mediaUrlParts(url);
  return parts !== undefined && (!parts.isHttps || z.regexes.domain.test(parts.host));
};

const photoUrlSchema = mediaUrlSchema
  .max(PHOTO_LIMITS.urlLength)
  .refine(isDomainOrLocal, 'Photos come from a domain, or from this computer.');

/** One size of a photo; apps pick the smallest one that fills the screen. */
export const photoVariantSchema = z.strictObject({
  width: z.int().min(1).max(8192),
  url: photoUrlSchema,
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
