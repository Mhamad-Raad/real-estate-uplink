import type { Photo } from '../listing/photo.ts';
import type { StaffTour, StaffTourScene } from '../tour/staff-tour.ts';
import type { I18nText } from '../shared/text.ts';
import { sampleId } from './random.ts';

/**
 * Sample media lives on a host that cannot exist (`.invalid` is reserved), so a sample URL never
 * reaches a real server. Apps map sample photos to the files in `apps/mobile/assets/samples`.
 */
export const SAMPLE_MEDIA_ORIGIN = 'https://samples.uplink.invalid';

/** The sample photos in the repo (free Unsplash photos, removed before launch). */
export const SAMPLE_PHOTO_FILES = ['house-1.jpg', 'house-2.jpg', 'house-3.jpg'] as const;
export type SamplePhotoFile = (typeof SAMPLE_PHOTO_FILES)[number];

const PHOTO_PATH = `${SAMPLE_MEDIA_ORIGIN}/photos/`;

/** The sample file a URL points at, or undefined for a real photo. */
export const samplePhotoFile = (url: string): SamplePhotoFile | undefined =>
  SAMPLE_PHOTO_FILES.find((file) => url === `${PHOTO_PATH}${file}`);

/** A photo of the listing, cycling through the sample files from `offset`. */
export const samplePhoto = (owner: string, index: number, offset: number): Photo => {
  const file = SAMPLE_PHOTO_FILES[(offset + index) % SAMPLE_PHOTO_FILES.length] ?? 'house-1.jpg';
  return {
    id: sampleId(`photo:${owner}:${String(index)}`),
    width: 900,
    height: 1125,
    placeholder: null,
    variants: [{ width: 900, url: `${PHOTO_PATH}${file}` }],
  };
};

type RoomRow = readonly [key: string, name: I18nText];

const ROOMS: readonly RoomRow[] = [
  ['hall', { ckb: 'هۆڵ', ar: 'الصالة', en: 'Hall' }],
  ['kitchen', { ckb: 'چێشتخانە', ar: 'المطبخ', en: 'Kitchen' }],
  ['bedroom', { ckb: 'ژووری نوستن', ar: 'غرفة النوم', en: 'Bedroom' }],
  ['garden', { ckb: 'باخچە', ar: 'الحديقة', en: 'Garden' }],
];

const scene = (
  owner: string,
  rooms: readonly RoomRow[],
  [key, name]: RoomRow,
  index: number,
): StaffTourScene => {
  const neighbours = [rooms[index - 1], rooms[index + 1]].filter((room) => room !== undefined);
  return {
    id: key,
    name,
    floor: key === 'bedroom' ? 1 : 0,
    initialView: { yaw: 0, pitch: 0 },
    tiles: {
      baseUrl: `${SAMPLE_MEDIA_ORIGIN}/tours/${owner}/${key}/base.jpg`,
      tilesUrl: `${SAMPLE_MEDIA_ORIGIN}/tours/${owner}/${key}/tiles`,
      levels: [{ width: 4096, cols: 8, rows: 4 }],
    },
    links: neighbours.map(([to], i) => ({ to, yaw: i === 0 ? Math.PI : 0.5, pitch: 0 })),
    hotspots:
      key === 'kitchen'
        ? [
            {
              id: 'oven',
              yaw: 2,
              pitch: -0.2,
              title: { ckb: 'فڕنی نوێ', ar: 'فرن جديد', en: 'New oven' },
            },
          ]
        : [],
  };
};

/** A published walk-through: hall, kitchen, bedroom, and the garden when there is one. */
export const sampleTour = (
  owner: string,
  listingId: string,
  options: { readonly rooms: 3 | 4; readonly publishedAt: string },
): StaffTour => {
  const rooms = ROOMS.slice(0, options.rooms);
  return {
    id: sampleId(`tour:${owner}`),
    listingId,
    status: 'published',
    startSceneId: 'hall',
    scenes: rooms.map((room, index) => scene(owner, rooms, room, index)),
    version: 1,
    publishedAt: options.publishedAt,
    updatedAt: options.publishedAt,
  };
};
