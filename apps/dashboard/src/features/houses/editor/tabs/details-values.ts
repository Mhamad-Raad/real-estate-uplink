import {
  type DeedType,
  type FeatureCode,
  type ListingWrite,
  type PropertyType,
  type StaffListing,
} from '@uplink/contracts';
import { normalizePhone } from '@uplink/i18n';
import type { FormSlice } from '../form/use-listing-form';
import { countText, EMPTY_NUMBER, optionalText, parseCount } from '../form/parse-input';

export type DetailsValues = {
  propertyType: PropertyType;
  areaId: string;
  facts: {
    bedrooms: string;
    bathrooms: string;
    sizeM2: string;
    landM2: string;
    floors: string;
    floorNumber: string;
    yearBuilt: string;
    furnished: boolean;
  };
  features: FeatureCode[];
  /** `none` until a deed type is known. */
  deedType: DeedType | 'none';
  owner: { name: string; phone: string };
  internalNotes: string;
};

const FACT_FIELDS = [
  'bedrooms',
  'bathrooms',
  'landM2',
  'floors',
  'floorNumber',
  'yearBuilt',
] as const;

export type FactField = (typeof FACT_FIELDS)[number];

/** The facts each type has (PLAN §9): a floor number for apartments, land for houses and farms. */
export const factFieldsFor = (type: PropertyType): readonly FactField[] =>
  FACT_FIELDS.filter((field) => {
    switch (field) {
      case 'floorNumber':
        return type === 'apartment';
      case 'landM2':
        return type !== 'apartment';
      case 'bedrooms':
      case 'bathrooms':
      case 'floors':
      case 'yearBuilt':
        return true;
    }
  });

/** Facts the type does not have are left out, so a type change never leaves a hidden error. */
const factsOf = (type: PropertyType, facts: DetailsValues['facts']): ListingWrite['facts'] => {
  const counts = Object.fromEntries(
    factFieldsFor(type).flatMap((field) => {
      const value = parseCount(facts[field]);
      return value === undefined ? [] : [[field, value]];
    }),
  );
  return {
    ...counts,
    // Built area is needed: empty text stays empty so the schema names it.
    sizeM2: parseCount(facts.sizeM2) ?? EMPTY_NUMBER,
    furnished: facts.furnished,
  };
};

/** Type, area, facts, features, deed and the private owner details. */
export const detailsSlice: FormSlice<DetailsValues> = {
  fields: ['propertyType', 'areaId', 'facts', 'features', 'deedType', 'owner', 'internalNotes'],
  toValues: (listing: StaffListing) => ({
    propertyType: listing.propertyType,
    areaId: listing.areaId,
    facts: {
      bedrooms: countText(listing.facts.bedrooms),
      bathrooms: countText(listing.facts.bathrooms),
      sizeM2: countText(listing.facts.sizeM2),
      landM2: countText(listing.facts.landM2),
      floors: countText(listing.facts.floors),
      floorNumber: countText(listing.facts.floorNumber),
      yearBuilt: countText(listing.facts.yearBuilt),
      furnished: listing.facts.furnished,
    },
    features: [...listing.features],
    deedType: listing.deedType ?? 'none',
    owner: { name: listing.owner?.name ?? '', phone: listing.owner?.phone ?? '' },
    internalNotes: listing.internalNotes ?? '',
  }),
  toWrite: (values, base) => {
    const notes = optionalText(values.internalNotes);
    return {
      price: base.price,
      location: base.location,
      locationPrecision: base.locationPrecision,
      ...(base.address !== undefined && { address: base.address }),
      title: base.title,
      description: base.description,
      featured: base.featured,
      propertyType: values.propertyType,
      areaId: values.areaId,
      facts: factsOf(values.propertyType, values.facts),
      features: values.features,
      ...(values.deedType !== 'none' && { deedType: values.deedType }),
      owner: {
        name: values.owner.name,
        phone: normalizePhone(values.owner.phone) ?? values.owner.phone,
      },
      ...(notes !== undefined && { internalNotes: notes }),
    };
  },
};
