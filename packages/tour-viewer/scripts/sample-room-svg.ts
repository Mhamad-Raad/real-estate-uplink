/**
 * Draws the made-up sample rooms as equirectangular panoramas: a box room around the camera, its
 * walls, doors and furniture worked out on the sphere, so they look right in the viewer.
 */
import {
  SAMPLE_DOORS,
  SAMPLE_OVEN,
  SAMPLE_TOUR_LEVEL,
  type SampleTourRoom,
} from '@uplink/contracts/samples';

export const WIDTH = SAMPLE_TOUR_LEVEL.width;
export const HEIGHT = WIDTH / 2;

const EYE = 1.6;
const CEILING = 2.8 - EYE;
const FLOOR = -EYE;
const STEPS = 48;

type Wall = { readonly angle: number; readonly distance: number; readonly half: number };
type Room = { readonly x: number; readonly y: number };
type Point = readonly [number, number];

const walls = ({ x, y }: Room): readonly Wall[] => [
  { angle: 0, distance: y, half: x },
  { angle: Math.PI / 2, distance: x, half: y },
  { angle: Math.PI, distance: y, half: x },
  { angle: -Math.PI / 2, distance: x, half: y },
];

const xOf = (yaw: number) => WIDTH / 2 + (yaw / (2 * Math.PI)) * WIDTH;
const yOf = (pitch: number) => HEIGHT / 2 - (pitch / Math.PI) * HEIGHT;

const onWall = (wall: Wall, u: number, z: number): Point => {
  const yaw = wall.angle + Math.atan2(u, wall.distance);
  return [xOf(yaw), yOf(Math.atan2(z, Math.hypot(u, wall.distance)))];
};

/** The wall a direction meets, and how far along it that is. */
const wallAt = (room: Room, yaw: number) => {
  const wall =
    walls(room).find(({ angle, distance, half }) => {
      const offset = Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle));
      return Math.abs(offset) <= Math.atan2(half, distance);
    }) ?? walls(room)[0];
  if (!wall) throw new Error('A room has walls.');
  const offset = Math.atan2(Math.sin(yaw - wall.angle), Math.cos(yaw - wall.angle));
  return { wall, u: wall.distance * Math.tan(offset) };
};

const path = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;

/** A flat rectangle on a wall, drawn three times so it wraps around the panorama's edge. */
const panel = (wall: Wall, [u0, u1]: Point, [z0, z1]: Point, fill: string, extra = '') => {
  const top: Point[] = [];
  const bottom: Point[] = [];
  for (let step = 0; step <= STEPS; step++) {
    const u = u0 + ((u1 - u0) * step) / STEPS;
    top.push(onWall(wall, u, z1));
    bottom.unshift(onWall(wall, u, z0));
  }
  const d = path([...top, ...bottom]);
  return [-WIDTH, 0, WIDTH]
    .map((shift) => `<path transform="translate(${shift} 0)" d="${d}" fill="${fill}" ${extra}/>`)
    .join('');
};

/** A rectangle centred on a direction, `width` metres wide, from `z0` to `z1` above the eye. */
const thing = (room: Room, yaw: number, width: number, [z0, z1]: Point, fill: string) => {
  const { wall, u } = wallAt(room, yaw);
  return panel(wall, [u - width / 2, u + width / 2], [z0, z1], fill);
};

const door = (room: Room, yaw: number, beyond: string) =>
  thing(room, yaw, 1, [FLOOR, 0.55], '#5b4636') + thing(room, yaw, 0.84, [FLOOR, 0.47], beyond);

const window_ = (room: Room, yaw: number, width: number) =>
  thing(room, yaw, width + 0.12, [-0.75, 0.65], '#f7f4ee') +
  thing(room, yaw, width, [-0.69, 0.59], 'url(#sky)');

/** The sign that says these are samples, in Kurdish and English, on the wall in front. */
const sign = (room: Room, yaw: number) => {
  const [x, y] = onWall(wallAt(room, yaw).wall, wallAt(room, yaw).u, 0.05);
  return (
    thing(room, yaw, 1.5, [-0.35, 0.45], '#2a2538') +
    `<text x="${x.toFixed(1)}" y="${(y - 6).toFixed(1)}" font-size="34" font-weight="700" fill="#f2f0ea" text-anchor="middle" font-family="Geeza Pro, Arial, sans-serif">نموونە</text>` +
    `<text x="${x.toFixed(1)}" y="${(y + 30).toFixed(1)}" font-size="22" font-weight="700" fill="#c4b5fd" text-anchor="middle" letter-spacing="4" font-family="Helvetica, Arial, sans-serif">SAMPLE</text>`
  );
};

type Palette = {
  readonly ceiling: string;
  readonly walls: readonly [string, string, string, string];
  readonly floor: readonly [string, string];
};

const shell = (room: Room, { ceiling, walls: colors, floor }: Palette) =>
  `<rect width="${WIDTH}" height="${HEIGHT / 2}" fill="${ceiling}"/>` +
  `<rect y="${HEIGHT / 2}" width="${WIDTH}" height="${HEIGHT / 2}" fill="url(#floor)"/>` +
  `<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${floor[0]}"/><stop offset="1" stop-color="${floor[1]}"/></linearGradient>` +
  walls(room)
    .map((wall, index) =>
      panel(wall, [-wall.half, wall.half], [FLOOR, CEILING], colors[index] ?? colors[0]),
    )
    .join('') +
  walls(room)
    .map((wall) => panel(wall, [-wall.half, wall.half], [FLOOR, FLOOR + 0.1], '#f7f4ee'))
    .join('');

const SKY =
  '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb8f0"/><stop offset="1" stop-color="#d9ecfb"/></linearGradient>';

const hall = () => {
  const room = { x: 3, y: 2.6 };
  return (
    shell(room, {
      ceiling: '#f4efe6',
      walls: ['#e8d9c2', '#dfcdb3', '#e3d3bb', '#dccab0'],
      floor: ['#a07b57', '#6e5139'],
    }) +
    door(room, SAMPLE_DOORS.next.yaw, '#d5e0cf') +
    sign(room, -0.45) +
    window_(room, -Math.PI / 2, 1.6) +
    thing(room, 1.75, 2.2, [FLOOR, -0.85], '#3f6f73') +
    thing(room, 1.75, 2.2, [-0.85, -0.6], '#4f8589') +
    thing(room, Math.PI, 1, [-0.4, 0.4], '#c08a5b')
  );
};

const kitchen = () => {
  const room = { x: 2.6, y: 2.4 };
  return (
    shell(room, {
      ceiling: '#f6f5ef',
      walls: ['#d7e2d0', '#cfdbc8', '#d3dfcc', '#ccd8c4'],
      floor: ['#d9d1c4', '#a99f90'],
    }) +
    door(room, SAMPLE_DOORS.next.yaw, '#cdd6e6') +
    door(room, SAMPLE_DOORS.previous.yaw, '#e8d9c2') +
    window_(room, -0.75, 1.3) +
    thing(room, 1.6, 2.8, [FLOOR, -0.72], '#f3efe7') +
    thing(room, 1.6, 2.8, [-0.72, -0.66], '#3b3a40') +
    thing(room, 1.6, 2.8, [0.15, 0.9], '#f3efe7') +
    thing(room, SAMPLE_OVEN.yaw, 0.7, [-0.9, -0.2], '#2b2a30') +
    thing(room, SAMPLE_OVEN.yaw, 0.52, [-0.78, -0.36], '#56545e') +
    sign(room, -Math.PI / 2)
  );
};

const bedroom = () => {
  const room = { x: 2.4, y: 2.6 };
  return (
    shell(room, {
      ceiling: '#f3f2f6',
      walls: ['#cfd8e7', '#c7d1e2', '#cbd4e4', '#c3cddf'],
      floor: ['#bcae9f', '#8c7e70'],
    }) +
    door(room, SAMPLE_DOORS.next.yaw, '#b9dca9') +
    door(room, SAMPLE_DOORS.previous.yaw, '#d7e2d0') +
    window_(room, -0.55, 1.2) +
    thing(room, -Math.PI / 2, 1.8, [FLOOR, -0.45], '#7a6a8f') +
    thing(room, -Math.PI / 2, 1.7, [FLOOR, -1.0], '#efe9f5') +
    thing(room, 1.7, 1.2, [-0.25, 0.45], '#a78bfa') +
    sign(room, 1.7)
  );
};

const tree = (yaw: number, size: number) => {
  const x = xOf(yaw);
  const y = yOf(0) - 8;
  return [-WIDTH, 0, WIDTH]
    .map(
      (shift) =>
        `<g transform="translate(${shift} 0)"><rect x="${x - 5}" y="${y - size * 0.4}" width="10" height="${size * 0.5}" fill="#6b4e33"/><circle cx="${x}" cy="${y - size * 0.6}" r="${size * 0.45}" fill="#4d8a46"/></g>`,
    )
    .join('');
};

const garden = () => {
  const house = { x: 6, y: 2.4 };
  const backWall = walls(house)[2];
  if (!backWall) throw new Error('A room has walls.');
  return (
    `<rect width="${WIDTH}" height="${HEIGHT / 2}" fill="url(#sky)"/>` +
    `<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cb866"/><stop offset="1" stop-color="#3f7a35"/></linearGradient>` +
    `<rect y="${HEIGHT / 2}" width="${WIDTH}" height="${HEIGHT / 2}" fill="url(#grass)"/>` +
    `<circle cx="${xOf(-1.2)}" cy="${yOf(0.9)}" r="46" fill="#fff4c2"/>` +
    [-2.6, -1.9, -1.1, -0.4, 0.3, 1.0, 1.8, 2.4]
      .map((yaw, i) => tree(yaw, 70 + (i % 3) * 26))
      .join('') +
    panel(backWall, [-6, 6], [FLOOR, 1.6], '#e8d9c2') +
    door(house, SAMPLE_DOORS.previous.yaw, '#cfd8e7') +
    window_(house, Math.PI - 0.9, 1.2) +
    window_(house, Math.PI + 0.9, 1.2) +
    thing({ x: 2.5, y: 2.5 }, 0, 0.08, [FLOOR, -0.35], '#6b4e33') +
    sign({ x: 2.5, y: 2.5 }, 0)
  );
};

const ROOMS: Record<SampleTourRoom, () => string> = { hall, kitchen, bedroom, garden };

export const roomSvg = (room: SampleTourRoom) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><defs>${SKY}</defs>${ROOMS[room]()}</svg>`;
