import type { I18nText, ListingWrite, Locale, StaffListing } from '@uplink/contracts';
import type { FormSlice } from '../form/use-listing-form';
import { optionalText } from '../form/parse-input';

type Texts = Record<Locale, string>;

export type TranslationsValues = { title: Texts; description: Texts; address: Texts };

const textsOf = (text: I18nText | undefined): Texts => ({
  ckb: text?.ckb ?? '',
  ar: text?.ar ?? '',
  en: text?.en ?? '',
});

/** Kurdish stays as typed (empty is "needed"); Arabic and English may be left out. */
const i18nOf = ({ ckb, ar, en }: Texts) => {
  const arabic = optionalText(ar);
  const english = optionalText(en);
  return {
    ckb,
    ...(arabic !== undefined && { ar: arabic }),
    ...(english !== undefined && { en: english }),
  };
};

const isBlank = (texts: Texts) => Object.values(texts).every((text) => text.trim() === '');

/** Title, description and address in Kurdish, Arabic and English. */
export const translationsSlice: FormSlice<TranslationsValues> = {
  fields: ['title', 'description', 'address'],
  toValues: (listing: StaffListing) => ({
    title: textsOf(listing.title),
    description: textsOf(listing.description),
    address: textsOf(listing.address),
  }),
  toWrite: (values, base): ListingWrite => {
    const { propertyType, price, facts, features, areaId, location, locationPrecision } = base;
    return {
      propertyType,
      price,
      facts,
      features,
      ...(base.deedType !== undefined && { deedType: base.deedType }),
      areaId,
      location,
      locationPrecision,
      owner: base.owner,
      ...(base.internalNotes !== undefined && { internalNotes: base.internalNotes }),
      featured: base.featured,
      title: i18nOf(values.title),
      description: i18nOf(values.description),
      // No address at all is fine; any address needs its Kurdish line.
      ...(!isBlank(values.address) && { address: i18nOf(values.address) }),
    };
  },
};
