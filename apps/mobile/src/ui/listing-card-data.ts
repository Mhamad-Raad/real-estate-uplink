import { type ListingCard, pickText } from '@uplink/contracts';
import type { Locale } from '@uplink/i18n';
import { photoSource } from '@/lib/photo-source';
import type { ListingCardData } from './listing-card';

/** A card from the API in the words of the app's language, ready for `ListingCard`. */
export const toListingCardData = (card: ListingCard, locale: Locale): ListingCardData => ({
  title: pickText(card.title, locale),
  area: pickText(card.area.name, locale),
  photo: photoSource(card.coverPhoto),
  facts: card.facts,
  price: card.price,
  hasTour: card.hasTour,
});
