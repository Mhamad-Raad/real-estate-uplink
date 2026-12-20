import { fontFamily, type FontFamily, type FontWeight } from '@uplink/design-tokens';

const PACKAGES = 'node_modules/@expo-google-fonts';

const FILES: Record<FontFamily, { folder: string; name: string; weights: FontWeight[] }> = {
  arabic: { folder: 'vazirmatn', name: 'Vazirmatn', weights: [400, 500, 600, 700] },
  latin: { folder: 'space-grotesk', name: 'SpaceGrotesk', weights: [400, 500, 600, 700] },
  mono: { folder: 'jetbrains-mono', name: 'JetBrainsMono', weights: [500] },
};

const WEIGHT_NAMES: Record<FontWeight, string> = {
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
};

export const fontFiles = (family: FontFamily) => {
  const { folder, name, weights } = FILES[family];
  return weights.map((weight) => {
    const cut = `${weight}${WEIGHT_NAMES[weight]}`;
    return { weight, path: `${PACKAGES}/${folder}/${cut}/${name}_${cut}.ttf` };
  });
};

const FAMILIES: FontFamily[] = ['arabic', 'latin', 'mono'];

/** Puts the fonts inside the app, under the same family names on both platforms. */
export const fontPlugin = {
  ios: { fonts: FAMILIES.flatMap((family) => fontFiles(family).map(({ path }) => path)) },
  android: {
    fonts: FAMILIES.map((family) => ({
      fontFamily: fontFamily[family],
      fontDefinitions: fontFiles(family),
    })),
  },
};
