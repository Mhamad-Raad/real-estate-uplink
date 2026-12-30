import { setUpTests } from 'react-native-reanimated';

// The native side does not exist in tests. The storage library then uses its in-memory version.
jest.mock('react-native-nitro-modules', () => ({ NitroModules: {} }));

setUpTests();

// The first test of a file also loads and compiles the app, which takes long on a busy CI machine.
jest.setTimeout(20_000);

// Gives lists a screen size in tests, so they render their first items.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('@shopify/flash-list/jestSetup');
