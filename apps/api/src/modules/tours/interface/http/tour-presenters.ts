import {
  mediaFailureSchema,
  type Locale,
  pickText,
  type SceneTiles,
  type StaffTour,
  type Tour as PublicTour,
  type TourImport as TourImportAnswer,
  type TourImportPlan as TourImportPlanAnswer,
  type TourImportRoom,
} from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import type { TourImportPlan } from '../../application/staff-tour-imports.ts';
import {
  hasUnpublishedChanges,
  type PublishedTour,
  type RoomImages,
  type Tour,
} from '../../domain/tour.ts';
import type { ImportRoom, TourImport } from '../../domain/tour-import.ts';

const presentTiles = (mediaUrl: MediaUrl, { baseKey, tiles }: RoomImages): SceneTiles => ({
  baseUrl: mediaUrl(baseKey),
  tilesUrl: mediaUrl(tiles.folderKey),
  levels: tiles.levels.map(({ width, cols, rows }) => ({ width, cols, rows })),
});

const direction = ({ yaw, pitch }: { readonly yaw: number; readonly pitch: number }) => ({
  yaw,
  pitch,
});

/** The tour as staff build it. Which file or folder a room came from stays on the server. */
export const presentStaffTour =
  (mediaUrl: MediaUrl) =>
  (tour: Tour): StaffTour => ({
    id: tour.id,
    listingId: tour.listingId,
    status: tour.published === null ? 'draft' : 'published',
    hasUnpublishedChanges: hasUnpublishedChanges(tour),
    startSceneId: tour.startSceneId,
    scenes: tour.scenes.map((scene) => ({
      id: scene.id,
      name: scene.name,
      floor: scene.floor,
      initialView: direction(scene.initialView),
      tiles: presentTiles(mediaUrl, scene.images),
      links: scene.links.map(({ to, ...at }) => ({ to, ...direction(at) })),
      hotspots: scene.hotspots.map(({ id, title, body, ...at }) => ({
        id,
        ...direction(at),
        title,
        ...(body === undefined ? {} : { body }),
      })),
    })),
    version: tour.version,
    publishedAt: tour.publishedAt?.toISOString() ?? null,
    updatedAt: tour.updatedAt.toISOString(),
  });

/** The tour customers walk through, in one language: only what the viewer needs. */
export const presentPublicTour = (
  { startSceneId, scenes }: PublishedTour,
  locale: Locale,
  mediaUrl: MediaUrl,
): PublicTour => ({
  startSceneId,
  scenes: scenes.map((scene) => ({
    id: scene.id,
    name: pickText(scene.name, locale),
    initialView: direction(scene.initialView),
    tiles: presentTiles(mediaUrl, scene),
    links: scene.links.map(({ to, ...at }) => ({ to, ...direction(at) })),
    hotspots: scene.hotspots.map(({ id, title, ...at }) => ({
      id,
      ...direction(at),
      title: pickText(title, locale),
    })),
  })),
});

const presentRoom = ({ id, name, file }: ImportRoom): TourImportRoom => ({
  id,
  name,
  status: file?.status ?? 'waiting',
  failure: mediaFailureSchema.nullable().parse(file?.failure ?? null),
  mediaId: file?.id ?? null,
});

export const presentTourImport = (tourImport: TourImport): TourImportAnswer => ({
  id: tourImport.id,
  listingId: tourImport.listingId,
  status: tourImport.status,
  rooms: tourImport.rooms.map(presentRoom),
  startedAt: tourImport.startedAt.toISOString(),
  updatedAt: tourImport.updatedAt.toISOString(),
});

export const presentTourImportPlan = (plan: TourImportPlan): TourImportPlanAnswer => ({
  import: presentTourImport(plan.tourImport),
  files: plan.files.map(({ roomId, paths }) => ({ roomId, paths: [...paths] })),
});
