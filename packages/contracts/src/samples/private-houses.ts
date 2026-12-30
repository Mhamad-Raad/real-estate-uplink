import { z } from 'zod';
import { factsSchema } from '../listing/facts.ts';
import {
  LISTING_TEXT_LIMITS,
  type StaffListing,
  listingOwnerSchema,
} from '../listing/listing-staff.ts';
import { PHOTO_LIMITS, photoSchema } from '../listing/photo.ts';
import { staffPriceSchema } from '../listing/price.ts';
import { featureCodeSchema, propertyTypeSchema } from '../shared/enums.ts';
import { toUsdCents } from '../shared/money.ts';
import { i18nLineSchema, i18nParagraphSchema } from '../shared/text.ts';
import type { StaffTour } from '../tour/staff-tour.ts';
import { tourWriteSchema } from '../tour/staff-tour.ts';
import {
  type SampleContext,
  placeNear,
  sampleCode,
  sampleListingId,
  sampleTourId,
} from './listing-rows.ts';
import type { StaffArea } from '../area.ts';
import { sampleAreaId } from './areas.ts';
import { SAMPLE_MEDIA_ORIGIN } from './media.ts';
import { daysAfter, daysBefore, sampleId } from './random.ts';

/*
 * Private sample houses: real tours the team may show only on their own computers, kept outside
 * the repo and read when `UPLINK_PRIVATE_SAMPLES` points at them. Nothing about them is written
 * here; this file only describes their shape and turns them into sample records.
 */

/** Folder names of private houses, as `house-1`. */
export const PRIVATE_HOUSE_KEY = /^house-\d{1,3}$/;

/** The made-up details of a private house (`facts.json`). Amounts are in the smallest unit. */
export const privateHouseFactsSchema = z.strictObject({
  /** A sample neighbourhood key, as `sarchnar` or `ankawa`. */
  area: z.string().regex(/^[a-z][a-z-]{1,40}$/),
  propertyType: propertyTypeSchema,
  price: staffPriceSchema,
  facts: factsSchema,
  features: z.array(featureCodeSchema).max(featureCodeSchema.options.length),
  title: i18nLineSchema(LISTING_TEXT_LIMITS.title),
  description: i18nParagraphSchema(LISTING_TEXT_LIMITS.description),
  owner: listingOwnerSchema,
  featuredRank: z.int().min(1).max(100).optional(),
});

export const privateSampleHouseSchema = z.strictObject({
  key: z.string().regex(PRIVATE_HOUSE_KEY),
  facts: privateHouseFactsSchema,
  tour: tourWriteSchema,
  photos: z.array(photoSchema).min(1).max(PHOTO_LIMITS.perListing),
});

export type PrivateHouseFacts = z.infer<typeof privateHouseFactsSchema>;
export type PrivateSampleHouse = z.infer<typeof privateSampleHouseSchema>;

const PRIVATE_PHOTO_PATH = `${SAMPLE_MEDIA_ORIGIN}/private/`;

/** The URL a private photo has in the samples. Like every sample URL, it never resolves. */
export const privatePhotoUrl = (key: string, file: string) =>
  `${PRIVATE_PHOTO_PATH}${key}/photos/${file}`;

/**
 * The path of a private photo below the private samples folder (`house-1/photos/photo-1.jpg`),
 * or undefined for any other URL. Apps serve it from the local test tour server.
 */
export const privatePhotoPath = (url: string): string | undefined => {
  if (!url.startsWith(PRIVATE_PHOTO_PATH)) return undefined;
  const path = url.slice(PRIVATE_PHOTO_PATH.length);
  return /^house-\d{1,3}\/photos\/photo-\d{1,2}\.jpg$/.test(path) ? path : undefined;
};

/** Private houses are numbered after the hand-written ones, from UPL-0101. */
const FIRST_NUMBER = 101;
const HOT_SCORE = 95;

const privateListing = (
  house: PrivateSampleHouse,
  number: number,
  context: SampleContext,
): StaffListing => {
  const { facts } = house;
  const { now, staffIds } = context;
  const code = sampleCode(number);
  const agent = staffIds[number % staffIds.length] ?? staffIds[0];
  return {
    id: sampleListingId(number),
    code,
    status: 'published',
    propertyType: facts.propertyType,
    price: facts.price,
    priceUsdCents: toUsdCents(
      { amount: facts.price.ours, currency: facts.price.currency },
      context.usdToIqd,
    ),
    facts: facts.facts,
    features: [...facts.features],
    areaId: sampleAreaId(facts.area),
    location: placeNear(context.centroid(facts.area), code),
    locationPrecision: 'approximate',
    title: facts.title,
    description: facts.description,
    owner: facts.owner,
    featured:
      facts.featuredRank === undefined
        ? null
        : { until: daysAfter(now, 14), rank: facts.featuredRank },
    photos: house.photos,
    tourId: sampleTourId(number),
    ownerAgreementMediaId: sampleId(`agreement:${code}`),
    photographerId: null,
    publishedAt: daysBefore(now, 1),
    closedAt: null,
    createdBy: agent,
    updatedBy: agent,
    version: 1,
    createdAt: daysBefore(now, 4),
    updatedAt: daysBefore(now, 1),
    isSample: true,
  };
};

const privateTour = (
  house: PrivateSampleHouse,
  listing: StaffListing,
  number: number,
): StaffTour => ({
  ...house.tour,
  id: sampleTourId(number),
  listingId: listing.id,
  status: 'published',
  version: 1,
  publishedAt: listing.publishedAt,
  updatedAt: listing.updatedAt,
});

/** The listings, tours and hot scores of the private houses, numbered from UPL-0101. */
export const privateHouseRecords = (
  houses: readonly PrivateSampleHouse[],
  context: SampleContext & { readonly areas: ReadonlyMap<string, StaffArea> },
) =>
  houses.map((house, index) => {
    const { area } = house.facts;
    if (context.areas.get(sampleAreaId(area))?.kind !== 'neighborhood') {
      throw new Error(`A private house is in "${area}", which is not a sample neighbourhood.`);
    }
    const number = FIRST_NUMBER + index;
    const listing = privateListing(house, number, context);
    return { listing, tour: privateTour(house, listing, number), hotScore: HOT_SCORE };
  });
