/**
 * Reads the parts of a Pano2VR (6.x) `pano.xml` a tour needs: rooms, their cube tiles, start
 * views, titles and the links between rooms. Everything else in the file (info points, sounds,
 * user data such as places, tags, authors and contact details) is never read.
 */
import { TOUR_LIMITS } from '@uplink/contracts';
import { Pano2vrError, type Pano2vrProblem } from './errors.ts';
import { isTilePattern } from './room-files.ts';
import { cleanTitle } from './room-names.ts';
import { type XmlElement, readXml } from './xml.ts';

export type Pano2vrView = { readonly pan: number; readonly tilt: number };
export type Pano2vrLink = Pano2vrView & { readonly to: string };

/** What it takes to put a room's tiles back together into the six faces of a cube. */
export type CubeFacts = {
  /** Width of a cube face, in pixels. */
  readonly faceSize: number;
  readonly tileSize: number;
  /** Pixels a tile repeats of each neighbour. */
  readonly overlap: number;
};

export type Pano2vrRoom = CubeFacts & {
  /** Pano2VR's own id, `node<number>`. */
  readonly id: string;
  /** As written in Pano2VR, on one line; can be empty or only a number. */
  readonly title: string;
  /** Path of one tile below the export folder, as `tiles/node1/cf_%c/l_%l/c_%x/tile_%y.jpg`. */
  readonly tileUrl: string;
  /** Folder number (`%l`) of the level we read. Pano2VR counts levels from the smallest. */
  readonly level: number;
  readonly start: Pano2vrView;
  /** Doors to other rooms of the tour. */
  readonly links: readonly Pano2vrLink[];
};

export type Pano2vrTour = { readonly startId: string; readonly rooms: readonly Pano2vrRoom[] };

/** A real tour of 25 rooms is about 65 KB. */
export const MAX_XML_BYTES = 2 * 1024 * 1024;
/**
 * The widest face we read. The widest panorama we make (8192 px) shows about 2600 px of a face, so
 * when a face is wider than this, its next smaller level has all the detail we can keep.
 */
export const MAX_FACE = 4096;
/** Smaller than any room someone could look around in. */
const MIN_FACE = 256;
/** Pano2VR cuts tiles of 256 to 1024 px; tiny tiles would mean many thousands of files. */
const MIN_TILE = 128;
const MAX_OVERLAP = 8;
const MAX_LEVEL_WIDTH = 65_536;
/** Pano2VR writes a pan within one turn of zero; a few turns more still say where to look. */
const MAX_PAN = 3600;
const MAX_TILT = 360;

const NODE_ID = /^node\d{1,4}$/;
const NODE_LINK = /^\{(node\d{1,4})\}$/;
const NUMBER = /^[+-]?\d{1,9}(?:\.\d{1,30})?(?:e[+-]?\d{1,2})?$/i;

type Refuse = (code: Pano2vrProblem) => never;

const childOf = (parent: XmlElement, name: string) =>
  parent.children.find((child) => child.name === name);
const childrenOf = (parent: XmlElement, name: string) =>
  parent.children.filter((child) => child.name === name);

const numberOf = (element: XmlElement | undefined, name: string) => {
  const text = element?.attributes.get(name)?.trim() ?? '';
  return NUMBER.test(text) ? Number(text) : Number.NaN;
};

const viewOf = (element: XmlElement | undefined, refuse: Refuse): Pano2vrView => {
  const pan = numberOf(element, 'pan');
  const tilt = numberOf(element, 'tilt');
  // Written so that a number that is missing or broken (NaN) is refused too.
  const isView = Math.abs(pan) <= MAX_PAN && Math.abs(tilt) <= MAX_TILT;
  return isView ? { pan, tilt } : refuse('broken_tour');
};

const readTiles = (panorama: XmlElement, refuse: Refuse) => {
  const input = childOf(panorama, 'input') ?? refuse('unexpected_tiles');
  const pixelsOf = (element: XmlElement, name: string, min: number, max: number) => {
    const value = numberOf(element, name);
    return Number.isInteger(value) && value >= min && value <= max
      ? value
      : refuse('unexpected_tiles');
  };
  const tileUrl = input.attributes.get('leveltileurl') ?? '';
  if (!isTilePattern(tileUrl)) refuse('unexpected_tiles');
  const widths = childrenOf(input, 'level')
    .map((level) => pixelsOf(level, 'width', 1, MAX_LEVEL_WIDTH))
    .sort((a, b) => a - b);
  if (new Set(widths).size !== widths.length) refuse('unexpected_tiles');
  const level = widths.findLastIndex((width) => width <= MAX_FACE);
  const faceSize = widths[level] ?? 0;
  if (faceSize < MIN_FACE) refuse('unexpected_tiles');
  return {
    tileUrl,
    faceSize,
    level,
    tileSize: pixelsOf(input, 'leveltilesize', MIN_TILE, MAX_LEVEL_WIDTH),
    overlap: pixelsOf(input, 'overlap', 0, MAX_OVERLAP),
  };
};

/**
 * Doors only: hotspots that open another room of the tour. Info points (`ht_info`), doors to the
 * room itself and doors to rooms that are not there are dropped.
 */
const readLinks = (
  panorama: XmlElement,
  id: string,
  ids: ReadonlySet<string>,
  refuse: Refuse,
): Pano2vrLink[] => {
  const links: Pano2vrLink[] = [];
  const hotspots = childOf(panorama, 'hotspots');
  for (const hotspot of hotspots ? childrenOf(hotspots, 'hotspot') : []) {
    if (hotspot.attributes.get('skinid') !== 'ht_node') continue;
    const to = NODE_LINK.exec(hotspot.attributes.get('url') ?? '')?.[1];
    if (to === undefined || to === id || !ids.has(to)) continue;
    if (links.length === TOUR_LIMITS.linksPerScene) refuse('too_many_doors');
    links.push({ to, ...viewOf(hotspot, refuse) });
  }
  return links;
};

/**
 * The tour a `pano.xml` describes, or a `Pano2vrError`. The text may come from anyone: its size,
 * its counts, every number and every path are checked, and nothing in it is fetched or expanded.
 */
export const parsePanoXml = (xml: string): Pano2vrTour => {
  // Every character takes a byte or more, so the first check saves encoding a huge text.
  if (xml.length > MAX_XML_BYTES || new TextEncoder().encode(xml).byteLength > MAX_XML_BYTES) {
    throw new Pano2vrError('too_large');
  }
  const tour = readXml(xml);
  if (tour.name !== 'tour') throw new Pano2vrError('not_pano2vr');
  const panoramas = childrenOf(tour, 'panorama');
  if (panoramas.length === 0) throw new Pano2vrError('no_rooms');
  if (panoramas.length > TOUR_LIMITS.scenes) throw new Pano2vrError('too_many_rooms');
  const ids = new Set(panoramas.map((panorama) => panorama.attributes.get('id') ?? ''));
  const rooms = panoramas.map((panorama, index): Pano2vrRoom => {
    const refuse: Refuse = (code) => {
      throw new Pano2vrError(code, index + 1);
    };
    const id = panorama.attributes.get('id') ?? '';
    if (!NODE_ID.test(id)) refuse('broken_tour');
    const view = childOf(panorama, 'view');
    return {
      id,
      // Only the title is read from the user data.
      title: cleanTitle(childOf(panorama, 'userdata')?.attributes.get('title') ?? ''),
      ...readTiles(panorama, refuse),
      start: viewOf(view && childOf(view, 'start'), refuse),
      links: readLinks(panorama, id, ids, refuse),
    };
  });
  const startId = tour.attributes.get('start') ?? rooms[0]?.id ?? '';
  if (ids.size !== rooms.length || !ids.has(startId)) throw new Pano2vrError('broken_tour');
  return { startId, rooms };
};
