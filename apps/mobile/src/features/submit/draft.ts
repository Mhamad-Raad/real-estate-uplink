import type { Currency, Deal, PropertyType } from '@uplink/contracts';

/**
 * A photo picked on the phone: the picker's copy in the app cache. In Iteration 1 it stays there;
 * uploads come later. The library id, when the phone gives one, spots the same photo picked twice.
 */
export type DraftPhoto = {
  readonly uri: string;
  readonly assetId: string | null;
  readonly width: number;
  readonly height: number;
};

/** What the owner has typed so far, as typed. Numbers stay text until the form checks them. */
export type SubmissionDraft = {
  readonly ownerName: string;
  readonly ownerPhone: string;
  readonly cityId: string | null;
  readonly areaId: string | null;
  readonly propertyType: PropertyType | null;
  readonly deal: Deal | null;
  readonly bedrooms: string;
  readonly sizeM2: string;
  readonly price: string;
  readonly currency: Currency;
  readonly photos: readonly DraftPhoto[];
  readonly notes: string;
  readonly consent: boolean;
};

export const EMPTY_DRAFT: SubmissionDraft = {
  ownerName: '',
  ownerPhone: '',
  cityId: null,
  areaId: null,
  propertyType: null,
  deal: null,
  bedrooms: '',
  sizeM2: '',
  price: '',
  currency: 'USD',
  photos: [],
  notes: '',
  consent: false,
};

/** Whether leaving now would lose anything the owner typed or picked. */
export const hasDraftData = (draft: SubmissionDraft) =>
  draft.ownerName.trim() !== '' ||
  draft.ownerPhone.trim() !== '' ||
  draft.cityId !== null ||
  draft.areaId !== null ||
  draft.propertyType !== null ||
  draft.deal !== null ||
  draft.bedrooms.trim() !== '' ||
  draft.sizeM2.trim() !== '' ||
  draft.price.trim() !== '' ||
  draft.photos.length > 0 ||
  draft.notes.trim() !== '' ||
  draft.consent;
