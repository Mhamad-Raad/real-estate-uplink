import type { Photo } from '../listing/photo.ts';
import type { StaffTour, StaffTourScene } from '../tour/staff-tour.ts';
import { type SceneTiles, tilePath } from '../tour/tour.ts';
import type { I18nText } from '../shared/text.ts';
import { SAMPLE_MEDIA_ORIGIN, SAMPLE_PHOTO_FILES, SAMPLE_PHOTO_PATH } from './photo-urls.ts';
import { sampleId } from './random.ts';

/** A photo of the listing, cycling through the sample files from `offset`. */
export const samplePhoto = (owner: string, index: number, offset: number): Photo => {
  const file = SAMPLE_PHOTO_FILES[(offset + index) % SAMPLE_PHOTO_FILES.length] ?? 'house-1.jpg';
  return {
    id: sampleId(`photo:${owner}:${String(index)}`),
    width: 900,
    height: 1125,
    placeholder: null,
    variants: [{ width: 900, url: `${SAMPLE_PHOTO_PATH}${file}` }],
  };
};

type RoomRow = readonly [key: SampleTourRoom, name: I18nText];

/** The made-up rooms every sample tour walks through, drawn by the tour viewer's sample script. */
export const SAMPLE_TOUR_ROOMS = ['hall', 'kitchen', 'bedroom', 'garden'] as const;
export type SampleTourRoom = (typeof SAMPLE_TOUR_ROOMS)[number];

/** Small on purpose, so the rooms ship inside the app: one 2048 px level of 512 px tiles. */
export const SAMPLE_TOUR_LEVEL = { width: 2048, cols: 4, rows: 2 } as const;

const ROOMS: readonly RoomRow[] = [
  ['hall', { ckb: 'هۆڵ', ar: 'الصالة', en: 'Hall' }],
  ['kitchen', { ckb: 'چێشتخانە', ar: 'المطبخ', en: 'Kitchen' }],
  ['bedroom', { ckb: 'ژووری نوستن', ar: 'غرفة النوم', en: 'Bedroom' }],
  ['garden', { ckb: 'باخچە', ar: 'الحديقة', en: 'Garden' }],
];

/**
 * Where the doors are drawn in the sample rooms: the next room a little to the right ahead, the
 * room before it behind. Door handles sit below eye level.
 */
export const SAMPLE_DOORS = {
  next: { yaw: 0.5, pitch: -0.2 },
  previous: { yaw: Math.PI, pitch: -0.2 },
} as const;

/** Where the kitchen's oven is drawn, with its info point. */
export const SAMPLE_OVEN = { yaw: 2, pitch: -0.2 } as const;

const TOURS_PATH = `${SAMPLE_MEDIA_ORIGIN}/tours/`;

const tileFiles = (room: SampleTourRoom) => {
  const files: string[] = [];
  for (let col = 0; col < SAMPLE_TOUR_LEVEL.cols; col++) {
    for (let row = 0; row < SAMPLE_TOUR_LEVEL.rows; row++) {
      files.push(`${room}/tiles/${tilePath(0, col, row)}`);
    }
  }
  return files;
};

/** Every file of the sample rooms, as `<room>/base.jpg` and `<room>/tiles/<level>/<col>_<row>.jpg`. */
export const SAMPLE_TOUR_FILES: readonly string[] = SAMPLE_TOUR_ROOMS.flatMap((room) => [
  `${room}/base.jpg`,
  ...tileFiles(room),
]);

/**
 * The sample file a tour URL points at, or undefined for a real tour. Every sample tour shares the
 * same rooms, whatever house it belongs to.
 */
export const sampleTourFile = (url: string): string | undefined => {
  if (!url.startsWith(TOURS_PATH)) return undefined;
  const [house, ...rest] = url.slice(TOURS_PATH.length).split('/');
  if (house === undefined || !/^[A-Z0-9-]+$/.test(house)) return undefined;
  const file = rest.join('/');
  return SAMPLE_TOUR_FILES.includes(file) ? file : undefined;
};

/** Where the images of a sample room are, under the code of the house they are shown for. */
export const sampleRoomTiles = (owner: string, room: SampleTourRoom): SceneTiles => ({
  baseUrl: `${TOURS_PATH}${owner}/${room}/base.jpg`,
  tilesUrl: `${TOURS_PATH}${owner}/${room}/tiles`,
  levels: [SAMPLE_TOUR_LEVEL],
});

const scene = (
  owner: string,
  rooms: readonly RoomRow[],
  [key, name]: RoomRow,
  index: number,
): StaffTourScene => {
  const previous = rooms[index - 1];
  const next = rooms[index + 1];
  return {
    id: key,
    name,
    floor: key === 'bedroom' ? 1 : 0,
    // Facing the way on (in the last room, the way back), or its marker is off a narrow phone.
    initialView: { yaw: (next ? SAMPLE_DOORS.next : SAMPLE_DOORS.previous).yaw, pitch: 0 },
    tiles: sampleRoomTiles(owner, key),
    links: [
      ...(next ? [{ to: next[0], ...SAMPLE_DOORS.next }] : []),
      ...(previous ? [{ to: previous[0], ...SAMPLE_DOORS.previous }] : []),
    ],
    hotspots:
      key === 'kitchen'
        ? [
            {
              id: 'oven',
              ...SAMPLE_OVEN,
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
    hasUnpublishedChanges: false,
    startSceneId: 'hall',
    scenes: rooms.map((room, index) => scene(owner, rooms, room, index)),
    version: 1,
    publishedAt: options.publishedAt,
    updatedAt: options.publishedAt,
  };
};
