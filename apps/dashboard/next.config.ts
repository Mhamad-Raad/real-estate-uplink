import type { NextConfig } from 'next';

const config: NextConfig = {
  typedRoutes: true,
  // Shared packages ship TypeScript source.
  transpilePackages: ['@uplink/design-tokens', '@uplink/i18n'],
  poweredByHeader: false,
};

export default config;
