/**
 * Reads the private sample houses from a folder outside the repo, for Node only (the dashboard
 * server in development, scripts). Each `house-<n>` folder holds `facts.json`, `tour.json` and
 * `photos/photos.json`, made by the tour viewer's `import-pano2vr` and `cut-photos` scripts.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Photo } from '../listing/photo.ts';
import type { TourWrite } from '../tour/staff-tour.ts';
import {
  PRIVATE_HOUSE_KEY,
  type PrivateSampleHouse,
  privateSampleHouseSchema,
} from './private-houses.ts';
import { assertOutsideRepo } from './outside-repo.ts';
import { privatePhotoUrl } from './photo-urls.ts';
import { sampleId } from './random.ts';

const photoListSchema = z.strictObject({
  photos: z
    .array(
      z.strictObject({
        file: z.string().regex(/^photo-\d{1,2}\.jpg$/),
        width: z.int().min(1).max(8192),
        height: z.int().min(1).max(8192),
      }),
    )
    .min(1),
});

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

const photosOf = (key: string, folder: string): Photo[] =>
  photoListSchema
    .parse(readJson(join(folder, 'photos', 'photos.json')))
    .photos.map(({ file, width, height }) => ({
      id: sampleId(`private-photo:${key}:${file}`),
      width,
      height,
      placeholder: null,
      variants: [{ width, url: privatePhotoUrl(key, file) }],
    }));

/** Rooms are served from `<tourMediaUrl>/<house>/rooms/<scene>/`, whatever the file said. */
const withMedia = (tour: TourWrite, mediaUrl: string): TourWrite => ({
  ...tour,
  scenes: tour.scenes.map((scene) => ({
    ...scene,
    tiles: {
      ...scene.tiles,
      baseUrl: `${mediaUrl}/rooms/${scene.id}/base.jpg`,
      tilesUrl: `${mediaUrl}/rooms/${scene.id}/tiles`,
    },
  })),
});

const readHouse = (folder: string, key: string, tourMediaUrl: string): PrivateSampleHouse => {
  const house = join(folder, key);
  const parsed = privateSampleHouseSchema.parse({
    key,
    facts: readJson(join(house, 'facts.json')),
    tour: readJson(join(house, 'tour.json')),
    photos: photosOf(key, house),
  });
  return privateSampleHouseSchema.parse({
    ...parsed,
    tour: withMedia(parsed.tour, `${tourMediaUrl}/${key}`),
  });
};

const houseNumber = (key: string) => Number(key.slice('house-'.length));

/** Folders already checked: the dashboard loads the houses on every request. */
const checkedFolders = new Set<string>();

/**
 * Every `house-<n>` in `folder`, checked against the contracts. The folder must be an absolute
 * path outside the repo. Tour images are served from `tourMediaUrl` (the test tour server's
 * `/private`); photos keep sample URLs that apps map.
 */
export const loadPrivateHouses = (
  folder: string,
  { tourMediaUrl }: { readonly tourMediaUrl: string },
): PrivateSampleHouse[] => {
  if (!checkedFolders.has(folder)) {
    assertOutsideRepo(folder);
    checkedFolders.add(folder);
  }
  const mediaUrl = tourMediaUrl.replace(/\/+$/, '');
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && PRIVATE_HOUSE_KEY.test(entry.name))
    .map(({ name }) => name)
    .sort((a, b) => houseNumber(a) - houseNumber(b))
    .map((key) => readHouse(folder, key, mediaUrl));
};
