import type { ListingWrite } from '@uplink/contracts';
import type { DetailsValues } from '../editor/tabs/details-values';
import type { LocationValues } from '../editor/tabs/location-values';
import type { PricesValues } from '../editor/tabs/prices-values';
import type { TranslationsValues } from '../editor/tabs/translations-values';

/** What an empty form starts with. The place stays approximate until someone decides. */
export const NEW_DETAILS: DetailsValues = {
  propertyType: 'house',
  areaId: '',
  facts: {
    bedrooms: '',
    bathrooms: '',
    sizeM2: '',
    landM2: '',
    floors: '',
    floorNumber: '',
    yearBuilt: '',
    furnished: false,
  },
  features: [],
  deedType: 'none',
  owner: { name: '', phone: '' },
  internalNotes: '',
};

export const NEW_PRICES: PricesValues = {
  price: {
    currency: 'USD',
    official: '',
    ours: '',
    terms: {
      kind: 'cash',
      downPayment: '',
      monthlyPayment: '',
      months: '',
      period: 'monthly',
      deposit: '',
    },
  },
};

export const NEW_LOCATION: LocationValues = {
  location: { lat: '', lng: '' },
  locationPrecision: 'approximate',
};

const NO_TEXT = { ckb: '', ar: '', en: '' };

export const NEW_TRANSLATIONS: TranslationsValues = {
  title: NO_TEXT,
  description: NO_TEXT,
  address: NO_TEXT,
};

/** What the parts of the form are written onto; together they replace all of it. */
export const EMPTY_WRITE: ListingWrite = {
  propertyType: 'house',
  price: { currency: 'USD', official: 0, ours: 0, terms: { kind: 'cash' } },
  facts: { sizeM2: 0, furnished: false },
  features: [],
  areaId: '',
  location: { lat: 0, lng: 0 },
  locationPrecision: 'approximate',
  title: NO_TEXT,
  description: NO_TEXT,
  owner: { name: '', phone: '' },
  featured: null,
};
