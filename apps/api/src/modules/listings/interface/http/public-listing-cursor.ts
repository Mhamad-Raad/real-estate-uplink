import { type ListingFilters, listingCodeSchema, type ListingSort } from '@uplink/contracts';
import { z } from 'zod';
import type { PublicPosition } from '../../application/public-read-ports.ts';
import { decodePosition, encodePosition, hashOfFilters } from './listing-cursor.ts';

/** A cursor belongs to one search: its sort and its filters. */
const listOf = ({ sort, ...filters }: ListingFilters) => `public:${sort}:${hashOfFilters(filters)}`;

const positionSchemaOf = (sortValue: z.ZodType<number | null>) =>
  z.object({ sortValue, publishedAt: z.int(), code: listingCodeSchema });

/** What each sort keeps, so a made-up cursor never reaches the database with a wrong value. */
const POSITION: Readonly<Record<ListingSort, z.ZodType<PublicPosition>>> = {
  newest: positionSchemaOf(z.null()),
  price_asc: positionSchemaOf(z.int()),
  price_desc: positionSchemaOf(z.int()),
  hot: positionSchemaOf(z.number()),
};

export const encodePublicCursor = (filters: ListingFilters, position: PublicPosition): string =>
  encodePosition(listOf(filters), position);

export const decodePublicCursor = (
  filters: ListingFilters,
  cursor: string | undefined,
): PublicPosition | null => decodePosition(listOf(filters), POSITION[filters.sort], cursor);
