import { z } from 'zod';
import { decimalParam } from './decimal.ts';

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

/** A page request as a URL's query sends it: every value is text. */
export const pageQuerySchema = z.strictObject({
  cursor: cursorSchema.optional(),
  limit: decimalParam.pipe(z.int().min(1).max(PAGE_LIMIT.max)).optional(),
});

/** The query values of a page request, to put in a URL. */
export const pageQueryOf = ({ cursor, limit }: PageRequest): Record<string, string> => ({
  ...(cursor !== undefined && { cursor }),
  ...(limit !== undefined && { limit: String(limit) }),
});

export type PageRequest = z.input<typeof pageRequestSchema>;
export type PageQuery = z.infer<typeof pageQuerySchema>;
export type Page<Item> = { readonly items: readonly Item[]; readonly nextCursor: string | null };
