import { z } from 'zod';

export const PAGE_LIMIT = { default: 20, max: 50 } as const;

/** An opaque position in a list. Only the server reads it. */
export const cursorSchema = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[A-Za-z0-9_-]+$/);

export const pageRequestSchema = z.strictObject({
  cursor: cursorSchema.optional(),
  limit: z.int().min(1).max(PAGE_LIMIT.max).default(PAGE_LIMIT.default),
});

/** One page of a list; `nextCursor` is null on the last page. */
export const pageSchema = <Item extends z.ZodType>(item: Item) =>
  z.strictObject({
    items: z.array(item).max(PAGE_LIMIT.max),
    nextCursor: cursorSchema.nullable(),
  });

export type PageRequest = z.input<typeof pageRequestSchema>;
export type Page<Item> = { readonly items: readonly Item[]; readonly nextCursor: string | null };
