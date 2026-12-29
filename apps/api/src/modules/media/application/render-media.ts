import {
  documentKeyOf,
  ensurePhotoHeight,
  ensurePixelsAllowed,
  MAX_PIXELS,
  photoWidths,
  planPanorama,
  publicFolderOf,
} from '../domain/image-plan.ts';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ContentType, Media, MediaVariant } from '../domain/media.ts';
import type { ImageProcessor, MediaFiles, PhotoOutput, RawFile, ReadyChanges } from './ports.ts';

export type RenderDependencies = { readonly files: MediaFiles; readonly images: ImageProcessor };

const EXTENSIONS = { avif: 'avif', webp: 'webp', jpeg: 'jpg' } as const;

/** One variant per width: the JPEG every client shows, and the smaller formats beside it. */
const variantsOf = (folder: string, outputs: readonly PhotoOutput[]): MediaVariant[] => {
  const widths = [...new Set(outputs.map((output) => output.width))].sort((a, b) => a - b);
  return widths.map((width) => {
    const keyOf = (format: PhotoOutput['format']) =>
      outputs.some((output) => output.width === width && output.format === format)
        ? `${folder}/${String(width)}.${EXTENSIONS[format]}`
        : undefined;
    const avifKey = keyOf('avif');
    const webpKey = keyOf('webp');
    return {
      width,
      key: `${folder}/${String(width)}.jpg`,
      ...(avifKey === undefined ? {} : { avifKey }),
      ...(webpKey === undefined ? {} : { webpKey }),
    };
  });
};

const renderPhoto = async (
  { files, images }: RenderDependencies,
  media: Media,
  raw: RawFile,
): Promise<ReadyChanges> => {
  const size = await images.inspect(raw.bytes);
  ensurePixelsAllowed('photo', size.width, size.height);
  ensurePhotoHeight(size.width, size.height);
  const { outputs, placeholder } = await images.photo(
    raw.bytes,
    photoWidths(size.width),
    MAX_PIXELS.photo,
  );
  const folder = publicFolderOf(media.id, raw.sha256);
  for (const output of outputs) {
    const key = `${folder}/${String(output.width)}.${EXTENSIONS[output.format]}`;
    await files.writePublic(key, output.body, output.contentType);
  }
  return {
    ...size,
    checksum: raw.sha256,
    placeholder,
    variants: variantsOf(folder, outputs),
    tiles: null,
    documentKey: null,
  };
};

const renderPanorama = async (
  { files, images }: RenderDependencies,
  media: Media,
  raw: RawFile,
): Promise<ReadyChanges> => {
  const size = await images.inspect(raw.bytes);
  ensurePixelsAllowed('panorama', size.width, size.height);
  const plan = planPanorama(size.width, size.height);
  const folder = publicFolderOf(media.id, raw.sha256);
  await images.panorama(raw.bytes, plan, MAX_PIXELS.panorama, (path, file) =>
    files.writePublic(`${folder}/${path}`, file.body, file.contentType),
  );
  return {
    ...size,
    checksum: raw.sha256,
    placeholder: null,
    variants: [
      { width: plan.baseWidth, key: `${folder}/base.jpg` },
      { width: plan.lowWidth, key: `${folder}/low.jpg` },
    ],
    tiles: { folderKey: `${folder}/tiles`, levels: plan.levels },
    documentKey: null,
  };
};

/**
 * A PDF is kept as sent, after its first bytes proved it is one; a scanned image is re-encoded
 * like a photo, so its location data goes. Both stay in the private bucket.
 */
const renderDocument = async (
  { files, images }: RenderDependencies,
  media: Media,
  raw: RawFile,
  type: ContentType,
): Promise<ReadyChanges> => {
  const isPdf = type === 'application/pdf';
  if (!isPdf) {
    const size = await images.inspect(raw.bytes);
    ensurePixelsAllowed('document', size.width, size.height);
  }
  const key = documentKeyOf(media.id, raw.sha256, isPdf ? 'pdf' : 'jpg');
  const file = isPdf
    ? { body: raw.bytes, contentType: type }
    : await images.documentImage(raw.bytes, MAX_PIXELS.document);
  await files.writePrivate(key, file.body, file.contentType);
  return {
    width: null,
    height: null,
    checksum: raw.sha256,
    placeholder: null,
    variants: [],
    tiles: null,
    documentKey: key,
  };
};

/** Re-encodes the upload into what its kind shows, and answers what the row keeps of it. */
export const renderMedia = (
  dependencies: RenderDependencies,
  media: Media,
  raw: RawFile,
  type: ContentType,
): Promise<ReadyChanges> => {
  switch (media.kind) {
    case 'photo':
      return renderPhoto(dependencies, media, raw);
    case 'panorama':
      return renderPanorama(dependencies, media, raw);
    case 'document':
      return renderDocument(dependencies, media, raw, type);
    default:
      return assertNever(media.kind);
  }
};
