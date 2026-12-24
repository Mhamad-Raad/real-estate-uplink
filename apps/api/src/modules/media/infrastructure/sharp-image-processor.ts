import sharp, { type Sharp } from 'sharp';
import { rgbaToThumbHash } from 'thumbhash';
import type { EncodedFile, ImageProcessor, PhotoOutput } from '../application/ports.ts';
import { tilePath, TILE_SIZE } from '../domain/image-plan.ts';
import { MediaRejection } from '../domain/media-errors.ts';

const JPEG = { quality: 82, mozjpeg: true } as const;
const WEBP = { quality: 80 } as const;
const AVIF = { quality: 55, effort: 4 } as const;
const PLACEHOLDER_SIZE = 100;
// Tiles are encoded a few at a time, so a 16K level never holds all 512 encoders at once.
const TILE_BATCH = 16;

type Raw = { readonly data: Buffer; readonly width: number; readonly height: number };

/**
 * Opens the upload with a pixel limit and every libvips warning treated as an error, turned
 * upright from its orientation tag. Output written from it carries no metadata: sharp strips
 * EXIF, GPS, XMP and comments unless told to keep them, which this code never does.
 */
const open = (bytes: Uint8Array, maxPixels: number) =>
  sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning', autoOrient: true });

/** A failed write of an output: storage trouble, which the queue tries again. */
class WriteFailure extends Error {
  readonly original: unknown;

  constructor(original: unknown) {
    super('Writing an output failed', { cause: original });
    this.original = original;
  }
}

type Write = (path: string, file: EncodedFile) => Promise<void>;

const guarded =
  (write: Write): Write =>
  async (path, file) => {
    try {
      await write(path, file);
    } catch (error) {
      throw new WriteFailure(error);
    }
  };

/**
 * An error of the image library is about the file itself (broken, or not what it claims): it is
 * refused, not tried again. A failed write goes on as it was, so the queue retries it.
 */
const readable = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof WriteFailure) throw error.original;
    if (error instanceof MediaRejection) throw error;
    throw new MediaRejection('image_unreadable');
  }
};

const decode = async (image: Sharp): Promise<Raw> => {
  const { data, info } = await image
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

const fromRaw = (raw: Raw) =>
  sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 3 } });

const jpeg = async (image: Sharp): Promise<EncodedFile> => ({
  body: await image.jpeg(JPEG).toBuffer(),
  contentType: 'image/jpeg',
});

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
  inspect: (bytes) =>
    readable(async () => {
      const { autoOrient } = await sharp(bytes, { limitInputPixels: false }).metadata();
      return { width: autoOrient.width, height: autoOrient.height };
    }),
  photo: (bytes, widths, maxPixels) =>
    readable(async () => {
      const largest = Math.max(...widths);
      const raw = await decode(
        open(bytes, maxPixels).resize({ width: largest, withoutEnlargement: true }),
      );
      const outputs: PhotoOutput[] = [];
      for (const width of widths) outputs.push(...(await photoOutputs(raw, width)));
      return { outputs, placeholder: await placeholderOf(raw) };
    }),
  panorama: (bytes, plan, maxPixels, unguardedWrite) =>
    readable(async () => {
      const write = guarded(unguardedWrite);
      const largest = Math.max(...plan.levels.map((level) => level.width));
      const source = await decode(
        open(bytes, maxPixels).resize(largest, largest / 2, { fit: 'fill' }),
      );
      const base = plan.baseWidth;
      await write('base.jpg', await jpeg(fromRaw(source).resize(base, base / 2)));
      await write('low.jpg', await jpeg(fromRaw(source).resize(plan.lowWidth, plan.lowWidth / 2)));
      for (const [level, { width }] of plan.levels.entries()) {
        await writeTiles(await resized(source, width), level, write);
      }
    }),
  documentImage: (bytes, maxPixels) =>
    readable(async () => jpeg(open(bytes, maxPixels).flatten({ background: '#ffffff' }))),
});
