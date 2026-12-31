import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { type Pano2vrRoom, FACE_COUNT, parsePanoXml, roomFiles, tilePlaces } from '@uplink/pano2vr';
import { tileImageSize } from '@uplink/pano2vr/images';
import sharp from 'sharp';

/** A made-up Pano2VR export with many rooms. Nothing in it comes from a real house. */

const FACE_SIZE = 1500;
const TILE_SIZE = 500;
const OVERLAP = 1;

/** Every fourth room has no name, so staff and visitors see how such a room is shown. */
export const isNameless = (at: number) => at % 4 === 3;

const TITLES = [
  ['Hall', 'مدخل'],
  ['Study', 'مكتب'],
  ['Terrace', 'شرفة'],
] as const;

const titleOf = (at: number) => {
  const [english, arabic] = TITLES[at % 4] ?? [];
  return english === undefined ? '' : `${english} / ${arabic}`;
};

/** The rooms stand in a ring: a door ahead to the next, one behind to the last, one across. */
const doorsOf = (at: number, count: number) => {
  const across = (at + Math.floor(count / 2)) % count;
  const doors = [
    { to: (at + 1) % count, pan: 0 },
    { to: (at + count - 1) % count, pan: 180 },
    { to: across, pan: 90 },
  ];
  return doors.filter(
    ({ to }, index) => to !== at && doors.findIndex((door) => door.to === to) === index,
  );
};

const roomXml = (at: number, count: number) => {
  const doors = doorsOf(at, count).map(
    ({ to, pan }) =>
      `<hotspot url="{node${String(to + 1)}}" pan="${String(pan)}" tilt="-10" skinid="ht_node"/>`,
  );
  return `<panorama id="node${String(at + 1)}">
  <input overlap="${String(OVERLAP)}" leveltilesize="${String(TILE_SIZE)}"
    leveltileurl="tiles/node${String(at + 1)}/cf_%c/l_%l/c_%x/tile_%y.jpg">
    <level width="${String(FACE_SIZE)}" height="${String(FACE_SIZE)}"/>
  </input>
  <view><start pan="0" tilt="0" fov="70"/></view>
  <userdata title="${titleOf(at)}"/>
  <hotspots>${doors.join('')}</hotspots>
</panorama>`;
};

export const testExportXml = (count: number) => `<?xml version="1.0" encoding="UTF-8"?>
<tour start="node1">
${Array.from({ length: count }, (_, at) => roomXml(at, count)).join('\n')}
</tour>`;

/** One side of the room: walls in the room's own colour, with its number to know it by. */
const faceSvg = (at: number, face: number) => {
  const hue = String((at * 47) % 360);
  const light = [62, 56, 50, 56, 82, 30][face] ?? 50;
  const size = String(FACE_SIZE);
  const isWall = face < 4;
  const lines = Array.from({ length: 6 }, (_, line) => {
    const place = String(((line + 0.5) * FACE_SIZE) / 6);
    return `M${place} 0V${size}M0 ${place}H${size}`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="100%" height="100%" fill="hsl(${hue} 35% ${String(light)}%)"/>
    <path d="${lines.join('')}" stroke="#fff" stroke-opacity=".25" stroke-width="4"/>
    ${isWall ? `<text x="50%" y="45%" font-family="sans-serif" font-size="260" fill="#fff" text-anchor="middle">${String(at + 1)}</text>` : ''}
  </svg>`;
};

/** A face with the pixels past its edges that Pano2VR adds; ours repeat the edge. */
const drawFace = async (at: number, face: number) => {
  const drawn = await sharp(Buffer.from(faceSvg(at, face)))
    .removeAlpha()
    .png()
    .toBuffer();
  const extend = { top: OVERLAP, bottom: OVERLAP, left: OVERLAP, right: OVERLAP };
  return sharp(drawn)
    .extend({ ...extend, extendWith: 'copy' })
    .png()
    .toBuffer();
};

const writeRoom = async (folder: string, room: Pano2vrRoom, at: number) => {
  const faces = await Promise.all(
    Array.from({ length: FACE_COUNT }, (_, face) => drawFace(at, face)),
  );
  const files = roomFiles(room);
  for (const [index, place] of tilePlaces(room).entries()) {
    const file = join(folder, files[index] ?? '');
    const region = {
      left: place.col * TILE_SIZE,
      top: place.row * TILE_SIZE,
      ...tileImageSize(room, place),
    };
    await mkdir(dirname(file), { recursive: true });
    await writeFile(
      file,
      await sharp(faces[place.face]).extract(region).jpeg({ quality: 80 }).toBuffer(),
    );
  }
};

/** Writes the export into a new folder, as Pano2VR's own output looks: `pano.xml` and `tiles/`. */
export const writeTestExport = async (folder: string, count: number) => {
  // Fails when the folder is there, so nothing is ever overwritten.
  await mkdir(folder);
  const xml = testExportXml(count);
  const { rooms } = parsePanoXml(xml);
  for (const [at, room] of rooms.entries()) await writeRoom(folder, room, at);
  await writeFile(join(folder, 'pano.xml'), xml);
};
