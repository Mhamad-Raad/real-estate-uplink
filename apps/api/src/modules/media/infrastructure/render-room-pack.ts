import { decodeRoomPack } from '@uplink/contracts';
import { roomPanoramaWidth, tilePlaces } from '@uplink/pano2vr';
import { FLOOR_PATCH, readCubeFaces, renderRoom, tileImageSize } from '@uplink/pano2vr/images';
import type { EncodedFile, RoomPackFacts } from '../application/ports.ts';
import { detectContentType } from '../domain/file-type.ts';
import { tilePath } from '../domain/image-plan.ts';
import { MediaRejection } from '../domain/media-errors.ts';
import { decode, fromRaw, jpeg, open, type Raw, readUpload, sizeOf } from './sharp-pixels.ts';

const refuse = (reason: string): never => {
  throw new MediaRejection('image_unreadable', { cause: new Error(reason) });
};

/** The pixels of one tile, opened only when it is a JPEG of exactly the size its place needs. */
const readTile = async (
  bytes: Uint8Array,
  expected: { readonly width: number; readonly height: number },
): Promise<Raw> => {
  if (detectContentType(bytes) !== 'image/jpeg') refuse('a tile is not a JPEG');
  const size = await sizeOf(bytes);
  if (size.width !== expected.width || size.height !== expected.height) {
    refuse('a tile has another size than the room says');
  }
  return readUpload(() => decode(open(bytes, expected.width * expected.height)));
};

/**
 * Turns a room pack into the files an ordinary panorama gets: `base.jpg`, `low.jpg` and the tiles.
 * The pack is not trusted: only `facts`, which the API stored, say how many tiles there are and how
 * large. Stitching keeps a processor busy for seconds, so the worker runs this in a thread
 * (`renderRoomPackInThread`).
 */
export const renderRoomPackFiles = async (
  pack: Uint8Array,
  facts: RoomPackFacts,
  write: (path: string, file: EncodedFile) => Promise<void>,
) => {
  const places = tilePlaces(facts);
  const decoded = decodeRoomPack(pack, places.length);
  if (!decoded.ok) return refuse(`the room pack is damaged: ${decoded.problem}`);
  const { files } = decoded;
  const faces = await readCubeFaces(facts, (index, place) =>
    readTile(files[index] ?? refuse('a tile is missing'), tileImageSize(facts, place)),
  );
  await renderRoom(faces, roomPanoramaWidth(facts), FLOOR_PATCH, {
    encode: async (image, region) => (await jpeg(fromRaw(image).extract(region))).body,
    write: (path, body) => write(path, { body, contentType: 'image/jpeg' }),
    tilePath,
  });
};
