import type { MediaTiles, MediaVariant } from '@uplink/db';
import type { RoomImages } from '../domain/tour.ts';

/** What a media row keeps of a room's images: its smallest size is what shows first. */
export const roomImagesOf = (row: {
  readonly variants: MediaVariant[] | null;
  readonly tiles: MediaTiles | null;
}): RoomImages | null => {
  const base = row.variants?.[0];
  return base === undefined || row.tiles === null ? null : { baseKey: base.key, tiles: row.tiles };
};
