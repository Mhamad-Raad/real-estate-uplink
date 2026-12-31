import next from '@next/eslint-plugin-next';
import { appBoundaries, base, logicalDirection, react } from '@uplink/config/eslint';

export default [
  { ignores: ['.next/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
  ...base,
  ...react,
  next.configs['core-web-vitals'],
  ...appBoundaries({ routes: 'app', mocksInLib: true }),
  ...logicalDirection,
];
