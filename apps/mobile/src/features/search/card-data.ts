import { pickText, type ListingCard, type Locale } from '@uplink/contracts';
import type { ListingCardData } from '@/ui';
import { photoSource } from '@/lib/photo-source';

/** A card from the API with its words in the app's language, as the kit card takes it. */
export const toCardData = (card: ListingCard, locale: Locale): ListingCardData => ({
  title: pickText(card.title, locale),
  area: pickText(card.area.name, locale),
  photo: photoSource(card.coverPhoto),
  facts: card.facts,
  price: card.price,
  hasTour: card.hasTour,
});
