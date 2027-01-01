import { setUpTests } from 'react-native-reanimated';

// The native side does not exist in tests. The storage library then uses its in-memory version.
jest.mock('react-native-nitro-modules', () => ({ NitroModules: {} }));

// The root layout listens to the network. A phone that says nothing counts as online.
jest.mock('expo-network', () => ({
  useNetworkState: () => ({}),
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({}),
}));

setUpTests();

// Node has these and the phones' engine (Hermes 260318099.0.5) does not, so without this only a
// phone would notice. Look again when React Native brings a newer Hermes.
const MISSING_IN_HERMES = [
  [Array, 'fromAsync'],
  [Array.prototype, 'toSorted'],
  [RegExp, 'escape'],
  [Intl, 'PluralRules'],
  [Intl, 'Locale'],
  [Intl, 'ListFormat'],
  [Intl, 'RelativeTimeFormat'],
  [Intl, 'DisplayNames'],
  [Intl, 'Segmenter'],
  [Intl.NumberFormat.prototype, 'formatToParts'],
] as const;
for (const [owner, name] of MISSING_IN_HERMES) Reflect.deleteProperty(owner, name);

// The first test of a file also loads and compiles the app, which takes long on a busy CI machine.
jest.setTimeout(20_000);

// Gives lists a screen size in tests, so they render their first items.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('@shopify/flash-list/jestSetup');
