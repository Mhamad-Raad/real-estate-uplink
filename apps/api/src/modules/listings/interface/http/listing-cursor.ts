import { createHash } from 'node:crypto';
import { idSchema, type StaffListingQuery } from '@uplink/contracts';
import { z } from 'zod';
import { DomainError } from '../../../../shared/kernel/errors.ts';
import type { ListingHistoryPosition, ListingPosition } from '../../application/read-ports.ts';

/** A cursor that does not parse, or belongs to another list or order. */
export class InvalidCursorError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';

  constructor() {
    super('The cursor is not valid for this list', { rule: 'cursor' });
  }
}

/**
 * A position as an opaque cursor: base64url JSON naming the list and order it came from, so a
 * cursor from one order is refused by another instead of skipping rows.
 */
export const encodePosition = (list: string, position: object): string =>
  Buffer.from(JSON.stringify({ ...position, list })).toString('base64url');

/** The position in a cursor of `list`, checked with its schema, or null without a cursor. */
export const decodePosition = <Position>(
  list: string,
  positionSchema: z.ZodType<Position>,
  cursor: string | undefined,
): Position | null => {
  if (cursor === undefined) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidCursorError();
    throw error;
  }
  const parsed = z.object({ list: z.literal(list) }).safeParse(payload);
  const position = positionSchema.safeParse(payload);
  if (!parsed.success || !position.success) throw new InvalidCursorError();
  return position.data;
};

const staffPositionSchema = z.object({ key: z.int(), id: idSchema });

export const encodeCursor = (list: string, { key, id }: ListingPosition) =>
  encodePosition(list, { key, id });

export const decodeCursor = (list: string, cursor: string | undefined): ListingPosition | null =>
  decodePosition(list, staffPositionSchema, cursor);

/** A short hash of a list's filters, whatever order they came in. */
export const hashOfFilters = (filters: object): string => {
  const entries = Object.entries(filters)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  const hash = createHash('sha256').update(JSON.stringify(entries)).digest('base64url');
  return hash.slice(0, 12);
};

const DEFAULT_SORT = { by: 'updated', order: 'desc' } as const;

/**
 * The list a Houses table cursor belongs to: its order and a short hash of its filters, so a
 * cursor sent with other filters is refused instead of starting mid-way through another list.
 */
export const houseListOf = ({ sort = DEFAULT_SORT, ...filters }: StaffListingQuery) =>
  `listings:${sort.by}:${sort.order}:${hashOfFilters(filters)}`;

/** The list a price history cursor belongs to: one house's. */
export const priceListOf = (listingId: string) => `prices:${listingId}`;

const historyPositionSchema = z.object({ key: z.int(), id: z.int().min(1) });

/** The list a history cursor belongs to: one house's. */
const historyListOf = (listingId: string) => `history:${listingId}`;

export const encodeHistoryCursor = (listingId: string, { key, id }: ListingHistoryPosition) =>
  encodePosition(historyListOf(listingId), { key, id });

export const decodeHistoryCursor = (listingId: string, cursor: string | undefined) =>
  decodePosition(historyListOf(listingId), historyPositionSchema, cursor);
