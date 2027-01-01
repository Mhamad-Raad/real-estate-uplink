import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FONTS, GLYPH_RANGES } from '@uplink/map-style';
import {
  IOSConfig,
  withDangerousMod,
  withXcodeProject,
  type ConfigPlugin,
} from 'expo/config-plugins';
import { MAP_GLYPHS_FOLDER } from './src/lib/map-glyphs-folder.ts';

const SOURCE = 'node_modules/@uplink/map-style/glyphs';
const RANGE_SIZE = 256;
const RANGE_COUNT = 256;

/**
 * A glyph file that says "no letters here". The map library (Android 13.6, iOS 6.31) leaves a whole
 * tile undrawn when one glyph file cannot be read, so a letter outside our ranges must find a file.
 */
const EMPTY_GLYPHS = Buffer.from([0x0a, 0x00]);

const ALL_RANGES = Array.from({ length: RANGE_COUNT }, (_, index) => {
  const first = index * RANGE_SIZE;
  return `${first}-${first + RANGE_SIZE - 1}`;
});

/** Puts a full set of the map's glyph files in `folder`, in place of what was there. */
export const writeGlyphs = async (projectRoot: string, folder: string) => {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  await cp(join(projectRoot, SOURCE), folder, { recursive: true, dereference: true });
  const ours = new Set<string>(GLYPH_RANGES);
  const empty = ALL_RANGES.filter((range) => !ours.has(range));
  await Promise.all(
    [...FONTS.regular, ...FONTS.bold].flatMap((font) =>
      empty.map((range) => writeFile(join(folder, font, `${range}.pbf`), EMPTY_GLYPHS)),
    ),
  );
};

/** The part we use of the `xcode` package, which comes without types. */
type XcodeProject = {
  getTarget: (productType: string) => { uuid: string } | null;
  addResourceFile: (path: string, options: { lastKnownFileType: string; target?: string }) => void;
};

const isXcodeProject = (project: unknown): project is XcodeProject =>
  typeof project === 'object' &&
  project !== null &&
  'getTarget' in project &&
  'addResourceFile' in project;

const withAndroidGlyphs: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const { projectRoot, platformProjectRoot } = modConfig.modRequest;
      const assets = join(platformProjectRoot, 'app/src/main/assets');
      await writeGlyphs(projectRoot, join(assets, MAP_GLYPHS_FOLDER));
      return modConfig;
    },
  ]);

const withIosGlyphs: ConfigPlugin = (config) => {
  const withFiles = withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const { projectRoot, platformProjectRoot } = modConfig.modRequest;
      await writeGlyphs(projectRoot, join(platformProjectRoot, MAP_GLYPHS_FOLDER));
      return modConfig;
    },
  ]);
  return withXcodeProject(withFiles, (modConfig) => {
    IOSConfig.XcodeUtils.ensureGroupRecursively(modConfig.modResults, 'Resources');
    const project: unknown = modConfig.modResults;
    if (!isXcodeProject(project)) throw new Error('The Xcode project cannot take files any more.');
    const app = project.getTarget('com.apple.product-type.application');
    // As one folder, so the files keep their paths inside the app. Does nothing when it is there.
    project.addResourceFile(MAP_GLYPHS_FOLDER, {
      lastKnownFileType: 'folder',
      ...(app && { target: app.uuid }),
    });
    return modConfig;
  });
};

/** Puts the map's glyph files inside the app, so its labels need no font server. */
export const withMapGlyphs: ConfigPlugin = (config) => withIosGlyphs(withAndroidGlyphs(config));
