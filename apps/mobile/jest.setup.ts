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

// Node has it and the phones' engine (Hermes) does not, so without this only a phone would notice.
Reflect.deleteProperty(Array.prototype, 'toSorted');

// The first test of a file also loads and compiles the app, which takes long on a busy CI machine.
jest.setTimeout(20_000);

// Gives lists a screen size in tests, so they render their first items.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('@shopify/flash-list/jestSetup');
