import type { ExpoConfig } from 'expo/config';
import { themes } from '@uplink/design-tokens';
import { fontPlugin } from './fonts.config.ts';
import { withLocalCleartext, withoutLocalCleartext } from './local-cleartext.config.ts';
import { withMapGlyphs } from './map-glyphs.config.ts';
import { parseApiUrl, plainHttpHost } from './src/lib/api-url.ts';

// The splash is dark in both modes.
const { color } = themes.dark;
const APP_ID = 'com.uplinkstudio.realestate';
// Drawn from assets/brand/mark-on-*.svg: the Uplink grid inside a house outline.
const BRAND = './assets/brand';

const config: ExpoConfig = {
  name: 'Uplink Real Estate',
  slug: 'uplink-real-estate',
  scheme: 'uplinkrealestate',
  version: '0.1.0',
  orientation: 'portrait',
  icon: `${BRAND}/icon.png`,
  userInterfaceStyle: 'automatic',
  backgroundColor: color.bg,
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: false,
    icon: {
      light: `${BRAND}/icon-ios-light.png`,
      dark: `${BRAND}/icon-ios-dark.png`,
      tinted: `${BRAND}/icon-ios-tinted.png`,
    },
  },
  android: {
    package: APP_ID,
    // The update-required screen opens it.
    playStoreUrl: `https://play.google.com/store/apps/details?id=${APP_ID}`,
    // The map library asks for exact location. We only ever use the approximate one.
    // The image picker's library asks for storage; the system photo picker does not need it.
    blockedPermissions: [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    adaptiveIcon: {
      foregroundImage: `${BRAND}/adaptive-foreground.png`,
      monochromeImage: `${BRAND}/adaptive-monochrome.png`,
      backgroundColor: color.bg,
    },
  },
  plugins: [
    // Its own page that lists every screen: a link could open it, untranslated.
    ['expo-router', { sitemap: false }],
    ['expo-localization', { supportsRTL: true }],
    [
      'expo-splash-screen',
      { backgroundColor: color.bg, image: `${BRAND}/splash.png`, imageWidth: 160 },
    ],
    'expo-status-bar',
    ['expo-font', fontPlugin],
    '@maplibre/maplibre-react-native',
    // The app only uses the system photo picker: no camera, no microphone.
    ['expo-image-picker', { cameraPermission: false, microphonePermission: false }],
    [
      'expo-location',
      {
        // The owner words this reason in ckb, ar and en before the first TestFlight upload (MEMORY).
        locationWhenInUsePermission:
          'Your approximate location picks the city nearest you. It stays on your phone.',
        // Only "while using the app", only approximate, and no motion data.
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        locationFullAccuracyPermission: false,
        motionUsagePermission: false,
        isIosReducedAccuracyByDefault: true,
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

/** Team builds that show the kit (see src/lib/kit-enabled.ts) also reach this computer over http. */
const isTeamBuild = process.env.EXPO_PUBLIC_SHOW_KIT === '1';
// Checked here, so a wrong address stops the build and not the app on a phone.
const apiUrl = parseApiUrl(process.env.EXPO_PUBLIC_API_URL, { isTeamBuild });

const withGlyphs = withMapGlyphs(config);

export default isTeamBuild
  ? withLocalCleartext(withGlyphs, { apiHost: plainHttpHost(apiUrl) })
  : withoutLocalCleartext(withGlyphs);
