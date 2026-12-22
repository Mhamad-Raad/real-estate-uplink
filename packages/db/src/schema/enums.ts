import { pgEnum } from 'drizzle-orm/pg-core';

export const staffRole = pgEnum('staff_role', [
  'owner',
  'admin',
  'agent',
  'photographer',
  'viewer',
]);

export const listingStatus = pgEnum('listing_status', [
  'draft',
  'in_review',
  'rejected',
  'published',
  'reserved',
  'sold',
  'rented',
  'archived',
]);

export const propertyType = pgEnum('property_type', ['house', 'apartment', 'farm']);
export const dealType = pgEnum('deal_type', ['sale', 'rent']);
export const paymentType = pgEnum('payment_type', ['cash', 'installments']);
export const currency = pgEnum('currency', ['USD', 'IQD']);
export const rentPeriod = pgEnum('rent_period', ['monthly', 'yearly']);
export const locationPrecision = pgEnum('location_precision', ['exact', 'approximate']);

export const listingPriceField = pgEnum('listing_price_field', [
  'official_price',
  'our_price',
  'down_payment',
  'monthly_payment',
  'deposit',
]);

export const mediaKind = pgEnum('media_kind', ['photo', 'panorama', 'document']);
export const mediaStatus = pgEnum('media_status', ['uploading', 'processing', 'ready', 'failed']);

export const tourStatus = pgEnum('tour_status', ['draft', 'published']);

export const submissionStatus = pgEnum('submission_status', [
  'new',
  'contacted',
  'visit_planned',
  'converted',
  'rejected',
]);

export const leadChannel = pgEnum('lead_channel', ['call', 'whatsapp', 'callback']);
export const leadStatus = pgEnum('lead_status', [
  'new',
  'contacted',
  'visit_booked',
  'negotiating',
  'won',
  'lost',
]);
export const locale = pgEnum('locale', ['ckb', 'ar', 'en']);

export const eventType = pgEnum('event_type', [
  'view',
  'tour_open',
  'save',
  'share',
  'call_tap',
  'whatsapp_tap',
]);

export const homeSectionType = pgEnum('home_section_type', [
  'manual',
  'hot',
  'latest',
  'saved_filter',
]);

export const areaKind = pgEnum('area_kind', ['governorate', 'city', 'neighborhood']);
