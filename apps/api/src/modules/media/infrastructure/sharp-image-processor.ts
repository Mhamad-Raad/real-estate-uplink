import type { ResizeOptions } from 'sharp';
import { rgbaToThumbHash } from 'thumbhash';
import type { EncodedFile, ImageProcessor, PhotoOutput } from '../application/ports.ts';
import { tilePath, TILE_SIZE } from '../domain/image-plan.ts';
import { renderRoomPackInThread } from './room-pack-runner.ts';
import { decode, fromRaw, JPEG, jpeg, open, type Raw, readUpload, sizeOf } from './sharp-pixels.ts';

const WEBP = { quality: 80 } as const;
const AVIF = { quality: 55, effort: 4 } as const;
const PLACEHOLDER_SIZE = 100;
// Tiles are encoded a few at a time, so a 16K level never holds all 512 encoders at once.
const TILE_BATCH = 16;
// An A4 page at 1000 dpi; keeps a long thin scan within what JPEG can hold.
const MAX_DOCUMENT_SIDE = 12_000;

type Write = (path: string, file: EncodedFile) => Promise<void>;

/**
 * Decodes the upload straight to the size needed, so a room is never held at full size. When that
 * fails, reading the pixels alone tells a broken file (refused) from trouble of our own (thrown).
 */
const decodeUpload = async (bytes: Uint8Array, maxPixels: number, size: ResizeOptions) => {
  try {
    return await decode(open(bytes, maxPixels).resize(size));
  } catch (error) {
    await readUpload(() => open(bytes, maxPixels).stats());
    throw error;
  }
};

const placeholderOf = async (raw: Raw) => {
  const { data, info } = await fromRaw(raw)
    .resize(PLACEHOLDER_SIZE, PLACEHOLDER_SIZE, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString('base64');
};

const photoOutputs = async (raw: Raw, width: number): Promise<PhotoOutput[]> => {
  const sized = () => fromRaw(raw).resize({ width, withoutEnlargement: true });
  const [avif, webp, jpg] = await Promise.all([
    sized().avif(AVIF).toBuffer(),
    sized().webp(WEBP).toBuffer(),
    sized().jpeg(JPEG).toBuffer(),
  ]);
  return [
    { width, format: 'avif', body: avif, contentType: 'image/avif' },
    { width, format: 'webp', body: webp, contentType: 'image/webp' },
    { width, format: 'jpeg', body: jpg, contentType: 'image/jpeg' },
  ];
};

const writeTiles = async (raw: Raw, level: number, write: Write) => {
  const regions: { col: number; row: number }[] = [];
  for (let col = 0; col < raw.width / TILE_SIZE; col++) {
    for (let row = 0; row < raw.height / TILE_SIZE; row++) regions.push({ col, row });
  }
  for (let start = 0; start < regions.length; start += TILE_BATCH) {
    await Promise.all(
      regions.slice(start, start + TILE_BATCH).map(async ({ col, row }) => {
        const region = {
          left: col * TILE_SIZE,
          top: row * TILE_SIZE,
          width: TILE_SIZE,
          height: TILE_SIZE,
        };
        const tile = await jpeg(fromRaw(raw).extract(region));
        await write(`tiles/${tilePath(level, col, row)}`, tile);
      }),
    );
  }
};

const resized = async (source: Raw, width: number): Promise<Raw> =>
  width === source.width && width / 2 === source.height
    ? source
    : decode(fromRaw(source).resize(width, width / 2, { fit: 'fill' }));

/** sharp (libvips) behind the image port. */
export const createSharpImageProcessor = (): ImageProcessor => ({
  // Only the header is read, so no pixel limit here: the domain refuses a large image by name.
  inspect: sizeOf,
  photo: async (bytes, widths, maxPixels) => {
    const largest = { width: Math.max(...widths), withoutEnlargement: true };
    const raw = await decodeUpload(bytes, maxPixels, largest);
    const outputs: PhotoOutput[] = [];
    for (const width of widths) outputs.push(...(await photoOutputs(raw, width)));
    return { outputs, placeholder: await placeholderOf(raw) };
  },
  panorama: async (bytes, plan, maxPixels, write) => {
    const largest = Math.max(...plan.levels.map((level) => level.width));
    const size = { width: largest, height: largest / 2, fit: 'fill' } as const;
    const source = await decodeUpload(bytes, maxPixels, size);
    const base = plan.baseWidth;
    await write('base.jpg', await jpeg(fromRaw(source).resize(base, base / 2)));
    await write('low.jpg', await jpeg(fromRaw(source).resize(plan.lowWidth, plan.lowWidth / 2)));
    for (const [level, { width }] of plan.levels.entries()) {
      await writeTiles(await resized(source, width), level, write);
    }
  },
  roomPack: renderRoomPackInThread,
  documentImage: async (bytes, maxPixels) => {
    const side = { width: MAX_DOCUMENT_SIDE, height: MAX_DOCUMENT_SIDE };
    const size = { ...side, fit: 'inside', withoutEnlargement: true } as const;
    return jpeg(fromRaw(await decodeUpload(bytes, maxPixels, size)));
  },
});
