import type { ListingWrite, LocationPrecision, StaffListing } from '@uplink/contracts';
import type { FormSlice } from '../form/use-listing-form';
import { parseDegrees } from '../form/parse-input';

export type LocationValues = {
  location: { lat: string; lng: string };
  locationPrecision: LocationPrecision;
};

/** Six decimals are about 10 cm: plenty for a house. */
export const degreesText = (degrees: number) => degrees.toFixed(6);

export const pointOf = (location: LocationValues['location']) => ({
  lat: parseDegrees(location.lat) ?? Number.NaN,
  lng: parseDegrees(location.lng) ?? Number.NaN,
});

/** The pin and whether customers see it exactly or only near the house. */
export const locationSlice: FormSlice<LocationValues> = {
  fields: ['location', 'locationPrecision'],
  toValues: ({ location, locationPrecision }: StaffListing) => ({
    location: { lat: degreesText(location.lat), lng: degreesText(location.lng) },
    locationPrecision,
  }),
  toWrite: (values, base): ListingWrite => ({
    ...base,
    location: pointOf(values.location),
    locationPrecision: values.locationPrecision,
  }),
};
