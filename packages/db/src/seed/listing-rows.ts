import {
  approximatePoint,
  dealOf,
  paymentOf,
  type Photo,
  type Point,
  type StaffListing,
  type StaffTour,
  type StaffTourScene,
} from '@uplink/contracts';
import { SAMPLE_MEDIA_ORIGIN, sampleId } from '@uplink/contracts/samples';
import type { GeoPoint } from '../schema/columns.ts';
import type {
  listings,
  media,
  PublishedTour,
  tourHotspots,
  tourLinks,
  tours,
  tourScenes,
} from '../schema/index.ts';

type Insert<T extends { $inferInsert: unknown }> = T['$inferInsert'];

const assertNever = (value: never): never => {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
};

const geo = ({ lat, lng }: Point): GeoPoint => ({ lng, lat });
const date = (instant: string | null) => (instant === null ? null : new Date(instant));

/** Sample media keys start with `samples/`; the API serves them from the sample media host. */
export const sampleKey = (url: string) => {
  const path = url.startsWith(`${SAMPLE_MEDIA_ORIGIN}/`)
    ? url.slice(SAMPLE_MEDIA_ORIGIN.length + 1)
    : '';
  if (path === '') throw new Error('Sample media must come from the sample media host.');
  return `samples/${path}`;
};

const termsColumns = ({ terms }: StaffListing['price']) => {
  switch (terms.kind) {
    case 'cash':
      return {};
    case 'installments':
      return {
        downPayment: terms.downPayment,
        monthlyPayment: terms.monthlyPayment,
        installmentMonths: terms.months,
      };
    case 'rent':
      return { rentPeriod: terms.period, deposit: terms.deposit ?? null };
    default:
      return assertNever(terms);
  }
};

/** Every sample house has its owner; staff answers may leave it out, the seed never does. */
const ownerOf = ({ owner, code }: StaffListing) => {
  if (owner === undefined) throw new Error(`Sample house ${code} has no owner.`);
  return owner;
};

export const listingRow = (listing: StaffListing, searchText: string): Insert<typeof listings> => ({
  id: listing.id,
  code: listing.code,
  status: listing.status,
  propertyType: listing.propertyType,
  deal: dealOf(listing.price.terms),
  payment: paymentOf(listing.price.terms) ?? null,
  currency: listing.price.currency,
  officialPrice: listing.price.official,
  ourPrice: listing.price.ours,
  priceUsdCents: listing.priceUsdCents,
  ...termsColumns(listing.price),
  bedrooms: listing.facts.bedrooms ?? null,
  bathrooms: listing.facts.bathrooms ?? null,
  sizeM2: listing.facts.sizeM2,
  landM2: listing.facts.landM2 ?? null,
  floors: listing.facts.floors ?? null,
  floorNumber: listing.facts.floorNumber ?? null,
  yearBuilt: listing.facts.yearBuilt ?? null,
  furnished: listing.facts.furnished,
  features: [...listing.features],
  deedType: listing.deedType ?? null,
  areaId: listing.areaId,
  photographerId: listing.photographerId,
  location: geo(listing.location),
  publicLocation: geo(
    listing.locationPrecision === 'approximate'
      ? approximatePoint(listing.location)
      : listing.location,
  ),
  locationPrecision: listing.locationPrecision,
  addressI18n: listing.address ?? null,
  titleI18n: listing.title,
  descriptionI18n: listing.description,
  searchText,
  ownerName: ownerOf(listing).name,
  ownerPhone: ownerOf(listing).phone,
  internalNotes: listing.internalNotes ?? null,
  featuredUntil: date(listing.featured?.until ?? null),
  featuredRank: listing.featured?.rank ?? null,
  publishedAt: date(listing.publishedAt),
  closedAt: date(listing.closedAt),
  createdBy: listing.createdBy,
  updatedBy: listing.updatedBy,
  isSample: listing.isSample,
  version: listing.version,
  createdAt: new Date(listing.createdAt),
  updatedAt: new Date(listing.updatedAt),
});

type PhotoOwner = { readonly listingId: string } | { readonly submissionId: string };

export const photoRow = (
  photo: Photo,
  owner: PhotoOwner,
  sortOrder: number,
): Insert<typeof media> => ({
  id: photo.id,
  ...owner,
  kind: 'photo',
  storageKey: `samples/originals/${photo.id}`,
  status: 'ready',
  width: photo.width,
  height: photo.height,
  variants: photo.variants.map(({ width, url }) => ({ width, key: sampleKey(url) })),
  placeholder: photo.placeholder,
  sortOrder,
  // Photos owners send with a submission are staff only until a house is made from them.
  isPrivate: 'submissionId' in owner,
});

export const agreementRow = (listing: StaffListing): Insert<typeof media> | undefined =>
  listing.ownerAgreementMediaId === null
    ? undefined
    : {
        id: listing.ownerAgreementMediaId,
        listingId: listing.id,
        kind: 'document',
        storageKey: `samples/agreements/${listing.code}.pdf`,
        status: 'ready',
        isPrivate: true,
      };

export type TourRows = {
  readonly tour: Insert<typeof tours> & { readonly id: string };
  readonly panoramas: Insert<typeof media>[];
  readonly scenes: Insert<typeof tourScenes>[];
  readonly links: Insert<typeof tourLinks>[];
  readonly hotspots: Insert<typeof tourHotspots>[];
  /** Set once the scenes exist. */
  readonly startSceneId: string;
};

const sceneIdOf = (tour: StaffTour) => (key: string) => sampleId(`scene:${tour.id}:${key}`);

const linkAndHotspotRows = (tour: StaffTour) => {
  const sceneId = sceneIdOf(tour);
  return {
    links: tour.scenes.flatMap((scene) =>
      scene.links.map((link) => ({
        id: sampleId(`link:${tour.id}:${scene.id}:${link.to}`),
        fromSceneId: sceneId(scene.id),
        toSceneId: sceneId(link.to),
        yaw: link.yaw,
        pitch: link.pitch,
      })),
    ),
    hotspots: tour.scenes.flatMap((scene) =>
      scene.hotspots.map((hotspot) => ({
        id: sampleId(`hotspot:${tour.id}:${scene.id}:${hotspot.id}`),
        sceneId: sceneId(scene.id),
        key: hotspot.id,
        yaw: hotspot.yaw,
        pitch: hotspot.pitch,
        titleI18n: hotspot.title,
        bodyI18n: hotspot.body ?? null,
      })),
    ),
  };
};

const panoramaIdOf = (tour: StaffTour, scene: StaffTourScene) =>
  sampleId(`panorama:${tour.id}:${scene.id}`);

const imagesOf = ({ tiles }: StaffTourScene) => ({
  baseKey: sampleKey(tiles.baseUrl),
  tiles: { folderKey: sampleKey(tiles.tilesUrl), levels: tiles.levels },
});

/** The copy customers get, as publishing makes it. */
const publishedCopy = (tour: StaffTour): PublishedTour => ({
  startSceneId: tour.startSceneId,
  scenes: tour.scenes.map((scene) => ({
    id: scene.id,
    mediaId: panoramaIdOf(tour, scene),
    name: scene.name,
    initialView: scene.initialView,
    ...imagesOf(scene),
    links: scene.links,
    hotspots: scene.hotspots.map(({ id, yaw, pitch, title }) => ({ id, yaw, pitch, title })),
  })),
});

const panoramaRow = (tour: StaffTour, scene: StaffTourScene): Insert<typeof media> => {
  const { baseKey, tiles } = imagesOf(scene);
  const width = Math.max(...tiles.levels.map((level) => level.width));
  return {
    id: panoramaIdOf(tour, scene),
    listingId: tour.listingId,
    kind: 'panorama',
    storageKey: `samples/panoramas/${tour.id}/${scene.id}`,
    status: 'ready',
    width,
    height: width / 2,
    variants: [{ width, key: baseKey }],
    tiles,
    isPrivate: false,
  };
};

export const tourRows = (tour: StaffTour): TourRows => {
  const isPublished = tour.status === 'published';
  const sceneId = sceneIdOf(tour);
  const scenes = tour.scenes.map((scene, sortOrder) => ({
    id: sceneId(scene.id),
    tourId: tour.id,
    key: scene.id,
    mediaId: panoramaIdOf(tour, scene),
    nameI18n: scene.name,
    floor: scene.floor,
    sortOrder,
    initialYaw: scene.initialView.yaw,
    initialPitch: scene.initialView.pitch,
  }));
  return {
    tour: {
      id: tour.id,
      listingId: tour.listingId,
      status: tour.status,
      publishedAt: date(tour.publishedAt),
      version: tour.version,
      published: isPublished ? publishedCopy(tour) : null,
      publishedVersion: isPublished ? tour.version : null,
    },
    panoramas: tour.scenes.map((scene) => panoramaRow(tour, scene)),
    scenes,
    ...linkAndHotspotRows(tour),
    startSceneId: sceneId(tour.startSceneId),
  };
};
