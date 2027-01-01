import type { Glyph as FontGlyph } from 'fontkit';
import type { Glyph } from './glyph-file.ts';

/** How MapLibre's glyph files are drawn: 24 px letters with 3 px around them, edge at 0.75. */
const SIZE = 24;
const BUFFER = 3;
const RADIUS = 8;
const CUTOFF = 0.25;
const CURVE_STEPS = 12;

type Point = readonly [x: number, y: number];
type Segment = readonly [from: Point, to: Point];

const onCurve = ([x0, y0]: Point, [cx, cy]: Point, [x1, y1]: Point, t: number): Point => {
  const s = 1 - t;
  return [s * s * x0 + 2 * s * t * cx + t * t * x1, s * s * y0 + 2 * s * t * cy + t * t * y1];
};

/** The outline as short straight lines, in pixels. */
const outline = ({ path }: FontGlyph, scale: number): Segment[] => {
  const segments: Segment[] = [];
  let start: Point = [0, 0];
  let pen: Point = start;
  const lineTo = (to: Point) => {
    segments.push([pen, to]);
    pen = to;
  };
  for (const { command, args } of path.commands) {
    const [a = 0, b = 0, c = 0, d = 0] = args.map((value) => value * scale);
    switch (command) {
      case 'moveTo':
        start = [a, b];
        pen = start;
        break;
      case 'lineTo':
        lineTo([a, b]);
        break;
      case 'quadraticCurveTo': {
        const from = pen;
        for (let step = 1; step <= CURVE_STEPS; step += 1) {
          lineTo(onCurve(from, [a, b], [c, d], step / CURVE_STEPS));
        }
        break;
      }
      case 'closePath':
        lineTo(start);
        break;
      case 'bezierCurveTo':
        throw new Error('Only TrueType outlines are supported.');
    }
  }
  return segments;
};

const distanceTo = ([x, y]: Point, [[x0, y0], [x1, y1]]: Segment) => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = dx * dx + dy * dy;
  const along = length === 0 ? 0 : ((x - x0) * dx + (y - y0) * dy) / length;
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
};

/** Non-zero winding, so parts of a letter that overlap stay filled. */
const isInside = ([x, y]: Point, segments: readonly Segment[]) => {
  let winding = 0;
  for (const [[x0, y0], [x1, y1]] of segments) {
    if (y0 <= y === y1 <= y) continue;
    if (x0 + ((y - y0) / (y1 - y0)) * (x1 - x0) > x) winding += y1 > y0 ? 1 : -1;
  }
  return winding !== 0;
};

const levelAt = (point: Point, segments: readonly Segment[]) => {
  const distance = Math.min(...segments.map((segment) => distanceTo(point, segment)));
  const signed = ((isInside(point, segments) ? -distance : distance) * 256) / RADIUS;
  return 255 - Math.max(0, Math.min(255, Math.trunc(signed + CUTOFF * 256)));
};

/** Draws one glyph of a font the way the map's other glyphs are drawn. */
export const drawGlyph = (
  id: number,
  glyph: FontGlyph,
  { unitsPerEm, ascent }: { unitsPerEm: number; ascent: number },
): Glyph => {
  const scale = SIZE / unitsPerEm;
  const segments = outline(glyph, scale);
  const xs = segments.map(([[x]]) => x);
  const ys = segments.map(([[, y]]) => y);
  const left = Math.round(Math.min(...xs));
  const top = Math.round(Math.max(...ys));
  const width = Math.round(Math.max(...xs)) - left;
  const height = top - Math.round(Math.min(...ys));
  const columns = width + 2 * BUFFER;
  const bitmap = Uint8Array.from({ length: columns * (height + 2 * BUFFER) }, (_, index) =>
    levelAt(
      [left - BUFFER + (index % columns) + 0.5, top + BUFFER - Math.floor(index / columns) - 0.5],
      segments,
    ),
  );
  return {
    id,
    bitmap,
    width,
    height,
    left,
    top: top - Math.round(ascent * scale),
    advance: Math.floor(glyph.advanceWidth * scale),
  };
};
