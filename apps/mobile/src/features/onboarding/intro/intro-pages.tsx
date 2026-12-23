import type { ComponentType } from 'react';
import { ContactPicture, PricePicture, ToursPicture } from './intro-pictures';

type IntroPage = {
  readonly key: string;
  readonly Picture: ComponentType;
  /** Words in the picture that screen readers must still hear; the picture itself is hidden. */
  readonly spoken?: 'intro.contact.ownerHidden';
};

/** DESIGN §3.2, approved by the owner: 360° tours, price through us, contact only us. */
export const INTRO_PAGES = [
  { key: 'tours', Picture: ToursPicture },
  { key: 'price', Picture: PricePicture },
  { key: 'contact', Picture: ContactPicture, spoken: 'intro.contact.ownerHidden' },
] as const satisfies readonly IntroPage[];
