import { setUpTests } from 'react-native-reanimated';

// The native side does not exist in tests. The storage library then uses its in-memory version.
jest.mock('react-native-nitro-modules', () => ({ NitroModules: {} }));

setUpTests();
