import { idSchema } from '@uplink/contracts';
import { z } from 'zod';
import { DomainError } from '../../../../shared/kernel/errors.ts';
import type { ListingPosition } from '../../application/read-ports.ts';

/** A cursor that does not parse, or belongs to another list or order. */
export class InvalidCursorError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';

  constructor() {
    super('The cursor is not valid for this list', { rule: 'cursor' });
  }
}

const payloadSchema = z.strictObject({ list: z.string(), key: z.int(), id: idSchema });

/**
 * A position as an opaque cursor: base64url JSON naming the list and order it came from, so a
 * cursor from one order is refused by another instead of skipping rows.
 */
export const encodeCursor = (list: string, { key, id }: ListingPosition): string =>
  Buffer.from(JSON.stringify({ list, key, id })).toString('base64url');

export const decodeCursor = (list: string, cursor: string | undefined): ListingPosition | null => {
  if (cursor === undefined) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidCursorError();
    throw error;
  }
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.list !== list) throw new InvalidCursorError();
  return { key: parsed.data.key, id: parsed.data.id };
};
