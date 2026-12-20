import type { ExpoConfig } from 'expo/config';
import { themes } from '@uplink/design-tokens';
import { fontPlugin } from './fonts.config.ts';

// The splash is dark in both modes.
const { color } = themes.dark;
const APP_ID = 'com.uplinkstudio.realestate';

const config: ExpoConfig = {
  name: 'Uplink Real Estate',
  slug: 'uplink-real-estate',
  scheme: 'uplinkrealestate',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: color.bg,
  ios: { bundleIdentifier: APP_ID, supportsTablet: false },
  android: {
    package: APP_ID,
    adaptiveIcon: { foregroundImage: './assets/icon.png', backgroundColor: color.bg },
  },
  plugins: [
    'expo-router',
    ['expo-localization', { supportsRTL: true }],
    [
      'expo-splash-screen',
      { backgroundColor: color.bg, image: './assets/icon.png', imageWidth: 120 },
    ],
    'expo-status-bar',
    ['expo-font', fontPlugin],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
