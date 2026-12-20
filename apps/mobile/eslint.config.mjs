import { appBoundaries, base, logicalDirection, react } from '@uplink/config/eslint';

export default [
  { ignores: ['ios/**', 'android/**', 'expo-env.d.ts'] },
  ...base,
  ...react,
  ...appBoundaries({ routes: 'app' }),
  ...logicalDirection,
];
