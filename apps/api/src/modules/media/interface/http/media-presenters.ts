import type {
  DocumentLink,
  MediaUpload,
  MediaUploadLinks,
  PhotoOrder,
  StaffMedia,
} from '@uplink/contracts';
import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';
import type { RenewedUpload } from '../../application/renew-upload.ts';
import type { StartedUpload } from '../../application/start-upload.ts';
import type { PhotoOrderResult } from '../../application/photo-order.ts';
import type { DocumentLink as Link } from '../../application/staff-media-reads.ts';
import type { Media } from '../../domain/media.ts';

const SAMPLE_PREFIX = 'samples/';

/** Turns a stored key into the address the apps load it from. */
export type MediaUrlOf = (key: string) => string;

/** Public files from the media host; the seed's sample files from the sample host. */
export const mediaUrls =
  (publicOrigin: string): MediaUrlOf =>
  (key) =>
    key.startsWith(SAMPLE_PREFIX)
      ? `${SAMPLE_MEDIA_ORIGIN}/${key.slice(SAMPLE_PREFIX.length)}`
      : `${publicOrigin}/${key}`;

/**
 * What staff see of a file. Only the fields of the contract are copied: storage keys, the upload
 * id and the private document's key stay on the server.
 */
export const presentStaffMedia =
  (urlOf: MediaUrlOf) =>
  (media: Media): StaffMedia => ({
    id: media.id,
    listingId: media.listingId,
    kind: media.kind,
    status: media.status,
    failure: media.failure,
    contentType: media.contentType,
    bytes: media.bytes,
    width: media.width,
    height: media.height,
    sortOrder: media.sortOrder,
    placeholder: media.placeholder,
    variants: media.isPrivate
      ? []
      : media.variants.map(({ width, key }) => ({ width, url: urlOf(key) })),
    createdAt: media.createdAt.toISOString(),
    updatedAt: media.updatedAt.toISOString(),
  });

export const presentUploadLinks = (upload: RenewedUpload): MediaUploadLinks => ({
  partSize: upload.partSize,
  parts: upload.parts.map(({ number, url }) => ({ number, url })),
  expiresAt: upload.expiresAt.toISOString(),
});

export const presentMediaUpload = (urlOf: MediaUrlOf, upload: StartedUpload): MediaUpload => ({
  media: presentStaffMedia(urlOf)(upload.media),
  ...presentUploadLinks(upload),
});

export const presentPhotoOrder = (urlOf: MediaUrlOf, order: PhotoOrderResult): PhotoOrder => ({
  listingId: order.listingId,
  version: order.version,
  photos: order.photos.map(presentStaffMedia(urlOf)),
});

export const presentDocumentLink = (link: Link): DocumentLink => ({
  url: link.url,
  expiresAt: link.expiresAt.toISOString(),
});
