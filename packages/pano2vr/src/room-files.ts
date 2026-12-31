import type { CubeFacts, Pano2vrRoom } from './pano-xml.ts';

/** The faces in Pano2VR's order: front, right, back, left, up, down. */
export const FACE_COUNT = 6;

export type TilePlace = { readonly face: number; readonly col: number; readonly row: number };

const PLACEHOLDERS = ['%c', '%l', '%x', '%y'] as const;
const MAX_PATTERN_LENGTH = 200;
// Folders and a file, each starting with a letter, digit, dash or underscore: never hidden, never
// "..", never absolute, no drive, no address.
const PLAIN_PATH = /^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.jpg$/;

const fill = (pattern: string, face: number, level: number, col: number, row: number) =>
  pattern
    .replace('%c', String(face))
    .replace('%l', String(level))
    .replace('%x', String(col))
    .replace('%y', String(row));

/** Whether a tile path from the file names each tile by a path that stays in the export folder. */
export const isTilePattern = (pattern: string) =>
  pattern.length <= MAX_PATTERN_LENGTH &&
  PLACEHOLDERS.every((placeholder) => pattern.split(placeholder).length === 2) &&
  PLAIN_PATH.test(fill(pattern, 0, 0, 0, 0));

/** The one order of a room's tiles: face, then column, then row. */
export const tilePlaces = ({ faceSize, tileSize }: Omit<CubeFacts, 'overlap'>): TilePlace[] => {
  const count = Math.ceil(faceSize / tileSize);
  const places: TilePlace[] = [];
  for (let face = 0; face < FACE_COUNT; face++) {
    for (let col = 0; col < count; col++) {
      for (let row = 0; row < count; row++) places.push({ face, col, row });
    }
  }
  return places;
};

/** The files of a room, relative to the export folder, in the order of `tilePlaces`. */
export const roomFiles = (room: Pano2vrRoom): string[] =>
  tilePlaces(room).map(({ face, col, row }) => fill(room.tileUrl, face, room.level, col, row));
