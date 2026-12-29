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

/** A photo with a URL for every size, instead of the storage keys. */
export const presentPhoto =
  (mediaUrl: MediaUrl) =>
  ({ id, width, height, placeholder, variants }: ListingPhoto): Photo => ({
    id,
    width,
    height,
    placeholder,
    variants: variants.map((variant) => ({ width: variant.width, url: mediaUrl(variant.key) })),
  });
