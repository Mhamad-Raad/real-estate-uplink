/**
 * A small made-up Pano2VR export for tests: two rooms, 288 px faces cut into 128 px tiles with a
 * 1 px overlap. Nothing in it comes from a real house.
 */
import type { TilePlace } from './room-files.ts';
import { type RawImage, createImage } from './images/raw-image.ts';

export const FIXTURE_FACTS = { faceSize: 288, tileSize: 128, overlap: 1 } as const;

const panorama = (id: string, title: string, hotspots: string) => `
  <panorama id="${id}">
    <input overlap="${String(FIXTURE_FACTS.overlap)}" leveltilesize="${String(FIXTURE_FACTS.tileSize)}"
      width="${String(FIXTURE_FACTS.faceSize)}" height="${String(FIXTURE_FACTS.faceSize)}"
      leveltileurl="tiles/${id}/cf_%c/l_%l/c_%x/tile_%y.jpg">
      <level width="${String(FIXTURE_FACTS.faceSize)}" height="${String(FIXTURE_FACTS.faceSize)}"/>
      <level width="${String(FIXTURE_FACTS.faceSize / 2)}" height="${String(FIXTURE_FACTS.faceSize / 2)}"/>
    </input>
    <view><start pan="-30" tilt="-10" fov="70"/></view>
    <userdata title="${title}" tags="Secret Studio" latitude="12.3456" longitude="65.4321" author="someone@example.com"/>
    <hotspots>${hotspots}</hotspots>
    <media><sound id="music"><source url="media/song.mp3"/></sound></media>
  </panorama>`;

export const FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<tour start="node2">
  ${panorama(
    'node2',
    'Living Room / غرفة المعيشة',
    `<hotspot url="{node5}" pan="90" tilt="-5" skinid="ht_node" title="Bedroom"/>
     <hotspot url="" pan="10" tilt="0" skinid="ht_info" description="Call +964 750 000 0000 or someone@example.com"/>
     <hotspot url="{node9}" pan="0" tilt="0" skinid="ht_node"/>
     <hotspot url="{node2}" pan="0" tilt="0" skinid="ht_node"/>`,
  )}
  ${panorama('node5', 'Bedroom / غرفة النوم', `<hotspot url="{node2}" pan="-90" tilt="-5" skinid="ht_node"/>`)}
</tour>`;

type Axis = readonly [x: number, y: number, z: number];
/** What each face looks at, and where its right and its bottom edge point: x right, y up, z ahead. */
const FACES: readonly { readonly ahead: Axis; readonly right: Axis; readonly down: Axis }[] = [
  { ahead: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  { ahead: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  { ahead: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
  { ahead: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  { ahead: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  { ahead: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
];

/** The colour of the fixture room in a direction: every direction has its own. */
export const colourAt = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  const channel = (value: number) => Math.round(128 + (110 * value) / length);
  return [channel(x), channel(y), channel(z)];
};

/** A logo straight below the camera, which the import must cover: 12° around, a colour no direction has. */
export const LOGO_COLOUR = [255, 0, 255] as const;
const LOGO_RADIUS = Math.tan((12 * Math.PI) / 180);

/** One whole face of the fixture room, whatever its size. */
export const fixtureFace = (face: number, size: number = FIXTURE_FACTS.faceSize): RawImage => {
  const image = createImage(size, size);
  const axes = FACES[face];
  if (axes === undefined) throw new Error('A cube has six faces.');
  const { ahead, right, down } = axes;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const u = (2 * (col + 0.5)) / size - 1;
      const v = (2 * (row + 0.5)) / size - 1;
      const at = (axis: 0 | 1 | 2) => ahead[axis] + u * right[axis] + v * down[axis];
      const isLogo = face === 5 && Math.hypot(u, v) < LOGO_RADIUS;
      const colour = isLogo ? LOGO_COLOUR : colourAt(at(0), at(1), at(2));
      image.data.set(colour, (row * size + col) * 3);
    }
  }
  return image;
};

/**
 * The tile of a face at a place, with the overlap Pano2VR adds on every side. Past the edge of the
 * face it has the logo's colour instead of the next face's, which shows if it is ever used.
 */
export const fixtureTile = (image: RawImage, { col, row }: Pick<TilePlace, 'col' | 'row'>) => {
  const { tileSize, overlap } = FIXTURE_FACTS;
  const left = col * tileSize;
  const top = row * tileSize;
  const width = Math.min(tileSize, image.width - left) + 2 * overlap;
  const height = Math.min(tileSize, image.height - top) + 2 * overlap;
  const tile = createImage(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [fromX, fromY] = [left + x - overlap, top + y - overlap];
      const isInside = fromX >= 0 && fromY >= 0 && fromX < image.width && fromY < image.height;
      const at = (fromY * image.width + fromX) * 3;
      const colour = isInside ? image.data.subarray(at, at + 3) : LOGO_COLOUR;
      tile.data.set(colour, (y * width + x) * 3);
    }
  }
  return tile;
};
