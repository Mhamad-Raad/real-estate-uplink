import type {
  DocumentLink,
  MediaUpload,
  MediaUploadLinks,
  PhotoOrder,
  StaffMedia,
} from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import type { RenewedUpload } from '../../application/renew-upload.ts';
import type { StartedUpload } from '../../application/start-upload.ts';
import type { PhotoOrderResult } from '../../application/photo-order.ts';
import type { DocumentLink as Link } from '../../application/staff-media-reads.ts';
import type { Media } from '../../domain/media.ts';

/**
 * What staff see of a file. Only the fields of the contract are copied: storage keys, the upload
 * id and the private document's key stay on the server.
 */
export const presentStaffMedia =
  (mediaUrl: MediaUrl) =>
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
      : media.variants.map(({ width, key }) => ({ width, url: mediaUrl(key) })),
    createdAt: media.createdAt.toISOString(),
    updatedAt: media.updatedAt.toISOString(),
  });

export const presentUploadLinks = (upload: RenewedUpload): MediaUploadLinks => ({
  partSize: upload.partSize,
  parts: upload.parts.map(({ number, url }) => ({ number, url })),
  expiresAt: upload.expiresAt.toISOString(),
});

export const presentMediaUpload = (mediaUrl: MediaUrl, upload: StartedUpload): MediaUpload => ({
  media: presentStaffMedia(mediaUrl)(upload.media),
  ...presentUploadLinks(upload),
});

export const presentPhotoOrder = (mediaUrl: MediaUrl, order: PhotoOrderResult): PhotoOrder => ({
  listingId: order.listingId,
  version: order.version,
  photos: order.photos.map(presentStaffMedia(mediaUrl)),
});

export const presentDocumentLink = (link: Link): DocumentLink => ({
  url: link.url,
  expiresAt: link.expiresAt.toISOString(),
});
