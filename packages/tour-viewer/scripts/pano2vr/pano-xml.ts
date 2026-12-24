/**
 * Reads the parts of a Pano2VR (6.x) `pano.xml` a tour needs: rooms, their cube tiles, start
 * views, titles and the links between rooms. Everything else in the file (info points, sounds,
 * user data such as places, tags, authors and contact details) is never read.
 */
import { JSDOM } from 'jsdom';

export type Pano2vrLink = { readonly to: string; readonly pan: number; readonly tilt: number };

export type Pano2vrRoom = {
  readonly id: string;
  readonly title: string;
  /** Path of one tile below the export folder, as `tiles/node1/cf_%c/l_%l/c_%x/tile_%y.jpg`. */
  readonly tileUrl: string;
  /** Width of a cube face at the largest level, in pixels. */
  readonly faceSize: number;
  /** Folder number (`%l`) of the largest level. Pano2VR counts levels from the smallest. */
  readonly level: number;
  readonly tileSize: number;
  readonly overlap: number;
  readonly start: { readonly pan: number; readonly tilt: number };
  readonly links: readonly Pano2vrLink[];
};

export type Pano2vrTour = { readonly startId: string; readonly rooms: readonly Pano2vrRoom[] };

const NODE_ID = /^node\d{1,4}$/;
const NODE_LINK = /^\{(node\d{1,4})\}$/;
// Letters, digits, dots, dashes, slashes and the four placeholders; never a way out of the folder.
const TILE_URL = /^(?!.*\.\.)[\w./-]*%c[\w./-]*%l[\w./-]*%x[\w./-]*%y[\w./-]*\.jpg$/;

const fail = (message: string): never => {
  throw new Error(`pano.xml: ${message}`);
};

const numberOf = (element: Element, name: string) => {
  const text = element.getAttribute(name)?.trim() ?? '';
  const value = Number(text);
  return text !== '' && Number.isFinite(value)
    ? value
    : fail(`<${element.tagName}> has no number in "${name}".`);
};

/** A whole number of pixels within limits, so a broken file cannot ask for endless work. */
const pixelsOf = (element: Element, name: string, min: number, max: number) => {
  const value = numberOf(element, name);
  return Number.isInteger(value) && value >= min && value <= max
    ? value
    : fail(`<${element.tagName}> has "${name}" outside ${String(min)} to ${String(max)}.`);
};

/** Larger faces would need gigabytes of memory to stitch. */
const MAX_FACE = 8192;
/** Pano2VR cuts tiles of 256 to 1024 px; tiny tiles would mean millions of files. */
const MIN_TILE = 128;
/** A tour of a few hundred rooms is well under this. */
export const MAX_XML_BYTES = 10 * 1024 * 1024;

const childOf = (parent: Element, name: string) =>
  parent.querySelector(`:scope > ${name}`) ?? fail(`<${parent.tagName}> has no <${name}>.`);

const readInput = (panorama: Element) => {
  const input = childOf(panorama, 'input');
  const tileUrl = input.getAttribute('leveltileurl') ?? '';
  if (!TILE_URL.test(tileUrl)) fail(`a room has an unexpected tile path.`);
  const widths = [...input.querySelectorAll(':scope > level')].map((level) =>
    pixelsOf(level, 'width', 1, MAX_FACE),
  );
  const ascending = [...widths].sort((a, b) => a - b);
  const faceSize = ascending.at(-1) ?? fail('a room has no tile levels.');
  return {
    tileUrl,
    faceSize,
    level: ascending.length - 1,
    tileSize: pixelsOf(input, 'leveltilesize', MIN_TILE, MAX_FACE),
    overlap: pixelsOf(input, 'overlap', 0, 8),
  };
};

/** Doors only: hotspots that open another room. Info points (`ht_info`) and the rest are dropped. */
const readLinks = (panorama: Element, id: string): Pano2vrLink[] =>
  [...panorama.querySelectorAll(':scope > hotspots > hotspot')].flatMap((hotspot) => {
    const to = NODE_LINK.exec(hotspot.getAttribute('url') ?? '')?.[1];
    if (hotspot.getAttribute('skinid') !== 'ht_node' || to === undefined || to === id) return [];
    return [{ to, pan: numberOf(hotspot, 'pan'), tilt: numberOf(hotspot, 'tilt') }];
  });

const readRoom = (panorama: Element): Pano2vrRoom => {
  const id = panorama.getAttribute('id') ?? '';
  if (!NODE_ID.test(id)) fail('a room has an unexpected id.');
  const start = childOf(childOf(panorama, 'view'), 'start');
  return {
    id,
    // Only the title is read from the user data.
    title: panorama.querySelector(':scope > userdata')?.getAttribute('title')?.trim() ?? '',
    ...readInput(panorama),
    start: { pan: numberOf(start, 'pan'), tilt: numberOf(start, 'tilt') },
    links: readLinks(panorama, id),
  };
};

export const parsePanoXml = (xml: string): Pano2vrTour => {
  if (Buffer.byteLength(xml) > MAX_XML_BYTES) fail('the file is too large.');
  // A Pano2VR tour has no DOCTYPE; refusing it rules out entity tricks.
  if (/<!DOCTYPE/i.test(xml)) fail('the file has a DOCTYPE, which a tour never has.');
  const { DOMParser } = new JSDOM('').window;
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) fail('the file is not valid XML.');
  const tour = document.documentElement;
  if (tour.tagName !== 'tour') fail('the file is not a Pano2VR tour.');
  const rooms = [...tour.querySelectorAll(':scope > panorama')].map(readRoom);
  const ids = new Set(rooms.map(({ id }) => id));
  if (ids.size !== rooms.length) fail('two rooms have the same id.');
  const startId = tour.getAttribute('start') ?? rooms[0]?.id ?? fail('the tour has no rooms.');
  if (!ids.has(startId)) fail('the start room does not exist.');
  return {
    startId,
    rooms: rooms.map((room) => ({ ...room, links: room.links.filter(({ to }) => ids.has(to)) })),
  };
};
