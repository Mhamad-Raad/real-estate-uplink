import type { z } from '@hono/zod-openapi';

/** One JSON answer for the OpenAPI document. */
export const answer = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { 'application/json': { schema } },
});

export const ACCEPTED = { accepted: true } as const;
