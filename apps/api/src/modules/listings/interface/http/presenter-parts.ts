import type { Facts as ContractFacts, I18nText, Photo } from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import type { ListingPhoto } from '../../application/read-ports.ts';
import type { Facts } from '../../domain/listing-facts.ts';

/* Pieces with nothing private in them, copied field by field, for the staff and public presenters. */

export const copyText = ({ ckb, ar, en }: I18nText): I18nText => ({
  ckb,
  ...(ar !== undefined && { ar }),
  ...(en !== undefined && { en }),
});

export const copyFacts = (facts: Facts): ContractFacts => ({
  ...(facts.bedrooms !== undefined && { bedrooms: facts.bedrooms }),
  ...(facts.bathrooms !== undefined && { bathrooms: facts.bathrooms }),
  sizeM2: facts.sizeM2,
  ...(facts.landM2 !== undefined && { landM2: facts.landM2 }),
  ...(facts.floors !== undefined && { floors: facts.floors }),
  ...(facts.floorNumber !== undefined && { floorNumber: facts.floorNumber }),
  ...(facts.yearBuilt !== undefined && { yearBuilt: facts.yearBuilt }),
  furnished: facts.furnished,
});

/** A photo with a URL for every size, or null when one of them cannot be served. */
const presentPhoto = (photo: ListingPhoto, mediaUrl: MediaUrl): Photo | null => {
  const variants: Photo['variants'][number][] = [];
  for (const { width, key } of photo.variants) {
    const url = mediaUrl(key);
    if (url === null) return null;
    variants.push({ width, url });
  }
  const { id, width, height, placeholder } = photo;
  return { id, width, height, placeholder, variants };
};

/** The photos that can be served; one that cannot is left out whole, never shown broken. */
export const presentPhotos = (photos: readonly ListingPhoto[], mediaUrl: MediaUrl): Photo[] =>
  photos.flatMap((photo) => {
    const shown = presentPhoto(photo, mediaUrl);
    return shown === null ? [] : [shown];
  });
