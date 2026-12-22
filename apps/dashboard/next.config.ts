import type { NextConfig } from 'next';

const isProduction = process.env.NODE_ENV === 'production';

// A staff tool that will hold personal data: never framed, never indexed. A full CSP with nonces follows.
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  ...(isProduction
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]
    : []),
];

const config: NextConfig = {
  typedRoutes: true,
  // Shared packages ship TypeScript source.
  transpilePackages: [
    '@uplink/api-client',
    '@uplink/contracts',
    '@uplink/design-tokens',
    '@uplink/i18n',
  ],
  poweredByHeader: false,
  headers: () => Promise.resolve([{ source: '/:path*', headers: securityHeaders }]),
};

export default config;
