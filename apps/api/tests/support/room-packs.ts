import { encodeRoomPack } from '@uplink/contracts';
import { tilePlaces } from '@uplink/pano2vr';
import { FIXTURE_FACTS, fixtureFace, fixtureTile } from '@uplink/pano2vr/testing';
import sharp from 'sharp';

const faces = [0, 1, 2, 3, 4, 5].map((face) => fixtureFace(face));

/** The 54 tiles of the made-up room as JPEGs, in the order of a room pack. */
export const roomTiles = (): Promise<Uint8Array[]> =>
  Promise.all(
    tilePlaces(FIXTURE_FACTS).map((place) => {
      const face = faces[place.face];
      if (face === undefined) throw new Error('A cube has six faces.');
      const { data, width, height } = fixtureTile(face, place);
      return sharp(data, { raw: { width, height, channels: 3 } })
        .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
        .toBuffer();
    }),
  );

export const roomPack = async () => encodeRoomPack(await roomTiles());

/** The room pack with one tile changed. */
export const roomPackWith = async (index: number, change: (tile: Uint8Array) => Uint8Array) =>
  encodeRoomPack((await roomTiles()).map((tile, at) => (at === index ? change(tile) : tile)));
