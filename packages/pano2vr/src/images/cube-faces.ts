import type { CubeFacts } from '../pano-xml.ts';
import { FACE_COUNT, type TilePlace, tilePlaces } from '../room-files.ts';
import type { CubeFaces } from './projection.ts';
import { type RawImage, type Region, copyPixels, createImage } from './raw-image.ts';

/** The part of the face a tile shows, without its overlap. */
const partOf = ({ faceSize, tileSize }: CubeFacts, { col, row }: TilePlace): Region => {
  const left = col * tileSize;
  const top = row * tileSize;
  return {
    left,
    top,
    width: Math.min(tileSize, faceSize - left),
    height: Math.min(tileSize, faceSize - top),
  };
};

/**
 * The size of the tile image at a place. Pano2VR puts `overlap` pixels of the neighbours around
 * every tile, at the edges of the face too, where they come from the next face.
 */
export const tileImageSize = (facts: CubeFacts, place: TilePlace) => {
  const { width, height } = partOf(facts, place);
  return { width: width + 2 * facts.overlap, height: height + 2 * facts.overlap };
};

/**
 * The six faces of a room, put together from its tiles. `readTile` answers the pixels of the tile
 * at a place in the order of `tilePlaces`; one column of tiles is read at a time, so the tiles take
 * little memory beside the faces.
 */
export const readCubeFaces = async (
  facts: CubeFacts,
  readTile: (index: number, place: TilePlace) => Promise<RawImage>,
): Promise<CubeFaces> => {
  const face = () => createImage(facts.faceSize, facts.faceSize);
  const faces: CubeFaces = [face(), face(), face(), face(), face(), face()];
  const places = tilePlaces(facts);
  const perColumn = Math.sqrt(places.length / FACE_COUNT);
  for (let start = 0; start < places.length; start += perColumn) {
    await Promise.all(
      places.slice(start, start + perColumn).map(async (place, offset) => {
        const tile = await readTile(start + offset, place);
        const target = faces[place.face];
        const size = tileImageSize(facts, place);
        if (target === undefined || tile.width !== size.width || tile.height !== size.height) {
          throw new Error('A tile does not have the size of its place in the face.');
        }
        const part = partOf(facts, place);
        const { overlap } = facts;
        copyPixels(tile, { ...part, left: overlap, top: overlap }, target, part);
      }),
    );
  }
  return faces;
};
