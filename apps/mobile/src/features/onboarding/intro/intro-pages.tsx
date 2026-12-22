import type { ComponentType } from 'react';
import { ContactPicture, PricePicture, ToursPicture } from './intro-pictures';

/** DESIGN §3.2, approved by the owner: 360° tours, price through us, contact only us. */
export const INTRO_PAGES = [
  { key: 'tours', Picture: ToursPicture },
  { key: 'price', Picture: PricePicture },
  { key: 'contact', Picture: ContactPicture },
] as const satisfies readonly { key: string; Picture: ComponentType }[];
