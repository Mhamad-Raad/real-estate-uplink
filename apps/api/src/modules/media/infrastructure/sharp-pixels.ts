import sharp, { type Sharp } from 'sharp';
import type { EncodedFile, ImageSize } from '../application/ports.ts';
import { detectContentType } from '../domain/file-type.ts';
import { countJpegScans, MAX_JPEG_SCANS } from '../domain/jpeg-scans.ts';
import { MediaRejection } from '../domain/media-errors.ts';

/** How every JPEG customers see is encoded. */
export const JPEG = { quality: 82, mozjpeg: true } as const;

/** RGB pixels, three bytes each, row by row. */
export type Raw = { readonly data: Uint8Array; readonly width: number; readonly height: number };

/** Native decoding cannot be stopped once it runs, so a JPEG made to take minutes is refused here. */
const refuseEndlessJpeg = (bytes: Uint8Array) => {
  if (detectContentType(bytes) !== 'image/jpeg' || countJpegScans(bytes) <= MAX_JPEG_SCANS) return;
  throw new MediaRejection('image_unreadable', { cause: new Error('the JPEG has too many scans') });
};

/**
 * Opens the upload with a pixel limit and every libvips warning treated as an error, turned
 * upright from its orientation tag. Output written from it carries no metadata: sharp strips
 * EXIF, GPS, XMP and comments unless told to keep them, which this code never does.
 */
export const open = (bytes: Uint8Array, maxPixels: number) => {
  refuseEndlessJpeg(bytes);
  return sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning', autoOrient: true });
};

// What the machine ran out of, not what is wrong with the file.
const OUT_OF_RESOURCES = /memory|alloc|resource|too many open|timed? ?out/i;

/**
 * Reads the upload itself: its header, or its pixels. An error here is about the file (broken, or
 * not what it claims), so it is refused, with the library's words as the cause; unless the machine
 * ran out of something, which the queue tries again. Encoding and writing never run through this:
 * their errors are ours, not the file's.
 */
export const readUpload = async <T>(read: () => Promise<T>): Promise<T> => {
  try {
    return await read();
  } catch (error) {
    if (error instanceof MediaRejection) throw error;
    if (error instanceof Error && OUT_OF_RESOURCES.test(error.message)) throw error;
    throw new MediaRejection('image_unreadable', { cause: error });
  }
};

/** What the header says. No pixel is read, so it is safe before any pixel limit is checked. */
export const headerOf = async (
  bytes: Uint8Array,
): Promise<ImageSize & { readonly isProgressive: boolean }> => {
  const { autoOrient, isProgressive } = await readUpload(() =>
    sharp(bytes, { limitInputPixels: false }).metadata(),
  );
  return { width: autoOrient.width, height: autoOrient.height, isProgressive };
};

/** The size as shown. */
export const sizeOf = async (bytes: Uint8Array): Promise<ImageSize> => {
  const { width, height } = await headerOf(bytes);
  return { width, height };
};

export const decode = async (image: Sharp): Promise<Raw> => {
  const { data, info } = await image
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

export const fromRaw = (raw: Raw) =>
  sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 3 } });

export const jpeg = async (image: Sharp): Promise<EncodedFile> => ({
  body: await image.jpeg(JPEG).toBuffer(),
  contentType: 'image/jpeg',
});
