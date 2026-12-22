import { z } from 'zod';

/** The one list of property types. A new type is added here and nowhere else. */
export const propertyTypeSchema = z.enum(['house', 'apartment', 'farm']);
export const dealSchema = z.enum(['sale', 'rent']);
export const paymentSchema = z.enum(['cash', 'installments']);
export const rentPeriodSchema = z.enum(['monthly', 'yearly']);
export const currencySchema = z.enum(['USD', 'IQD']);

export const listingStatusSchema = z.enum([
  'draft',
  'in_review',
  'rejected',
  'published',
  'reserved',
  'sold',
  'rented',
  'archived',
]);
/** The statuses a customer can see: on sale or rent, held for someone, or just gone. */
export const publicListingStatusSchema = listingStatusSchema.extract([
  'published',
  'reserved',
  'sold',
  'rented',
]);

export const locationPrecisionSchema = z.enum(['exact', 'approximate']);
export const deedTypeSchema = z.enum(['title_deed', 'agricultural', 'leasehold', 'other']);

export const featureCodeSchema = z.enum([
  'parking',
  'garden',
  'balcony',
  'elevator',
  'generator',
  'solar_power',
  'water_tank',
  'central_heating',
  'air_conditioning',
  'security',
  'pool',
  'storage',
  'maid_room',
  'well',
  'fruit_trees',
  'mountain_view',
]);

export const leadChannelSchema = z.enum(['call', 'whatsapp', 'callback']);
export const leadStatusSchema = z.enum([
  'new',
  'contacted',
  'visit_booked',
  'negotiating',
  'won',
  'lost',
]);
export const preferredTimeSchema = z.enum(['morning', 'afternoon', 'evening', 'any']);

export const submissionStatusSchema = z.enum([
  'new',
  'contacted',
  'visit_planned',
  'converted',
  'rejected',
]);

export const areaKindSchema = z.enum(['governorate', 'city', 'neighborhood']);
export const staffRoleSchema = z.enum(['owner', 'admin', 'agent', 'photographer', 'viewer']);
export const platformSchema = z.enum(['ios', 'android']);

export type PropertyType = z.infer<typeof propertyTypeSchema>;
export type Deal = z.infer<typeof dealSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type RentPeriod = z.infer<typeof rentPeriodSchema>;
export type Currency = z.infer<typeof currencySchema>;
export type ListingStatus = z.infer<typeof listingStatusSchema>;
export type PublicListingStatus = z.infer<typeof publicListingStatusSchema>;
export type LocationPrecision = z.infer<typeof locationPrecisionSchema>;
export type DeedType = z.infer<typeof deedTypeSchema>;
export type FeatureCode = z.infer<typeof featureCodeSchema>;
export type LeadChannel = z.infer<typeof leadChannelSchema>;
export type LeadStatus = z.infer<typeof leadStatusSchema>;
export type PreferredTime = z.infer<typeof preferredTimeSchema>;
export type SubmissionStatus = z.infer<typeof submissionStatusSchema>;
export type AreaKind = z.infer<typeof areaKindSchema>;
export type StaffRole = z.infer<typeof staffRoleSchema>;
export type Platform = z.infer<typeof platformSchema>;
