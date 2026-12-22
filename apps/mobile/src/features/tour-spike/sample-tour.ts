import type { Tour } from '@uplink/contracts';
import type { Locale } from '@uplink/i18n';

/** The test panoramas from `packages/tour-viewer/scripts`, served on this computer. */
const SERVER = process.env.EXPO_PUBLIC_TOUR_SPIKE_URL ?? 'http://127.0.0.1:8790';

const ROOMS: Record<Locale, readonly string[]> = {
  ckb: [
    'هۆڵ',
    'ژووری دانیشتن',
    'چێشتخانە',
    'ژووری نانخواردن',
    'ژووری نوستن 1',
    'ژووری نوستن 2',
    'حەمام',
    'ژووری میوان',
    'باڵکۆن',
    'باخچە',
  ],
  ar: [
    'الصالة',
    'غرفة الجلوس',
    'المطبخ',
    'غرفة الطعام',
    'غرفة النوم 1',
    'غرفة النوم 2',
    'الحمّام',
    'غرفة الضيوف',
    'الشرفة',
    'الحديقة',
  ],
  en: [
    'Hall',
    'Living room',
    'Kitchen',
    'Dining room',
    'Bedroom 1',
    'Bedroom 2',
    'Bathroom',
    'Guest room',
    'Balcony',
    'Garden',
  ],
};

// The way on is straight ahead, a little below the horizon; the way back is behind.
const NEXT_DOOR = { yaw: 0, pitch: -0.3 };
const BACK_DOOR = { yaw: Math.PI, pitch: -0.3 };

const roomId = (index: number) => `room-${index + 1}`;

/** Ten made-up rooms in a ring, each with a door forward and back. Only for the tour spike. */
export const sampleTour = (locale: Locale): Tour => {
  const names = ROOMS[locale];
  const count = names.length;
  return {
    startSceneId: roomId(0),
    scenes: names.map((name, index) => ({
      id: roomId(index),
      name,
      initialView: { yaw: 0, pitch: 0 },
      tiles: {
        baseUrl: `${SERVER}/${roomId(index)}/base.jpg`,
        tilesUrl: `${SERVER}/${roomId(index)}/tiles`,
        levels: [
          { width: 4096, cols: 8, rows: 4 },
          { width: 8192, cols: 16, rows: 8 },
        ],
      },
      links: [
        { to: roomId((index + 1) % count), ...NEXT_DOOR },
        { to: roomId((index + count - 1) % count), ...BACK_DOOR },
      ],
      hotspots: [],
    })),
  };
};

export const nextRoom = (tour: Tour, sceneId: string) => {
  const index = tour.scenes.findIndex(({ id }) => id === sceneId);
  return tour.scenes[(index + 1) % tour.scenes.length]?.id ?? tour.startSceneId;
};
