import type { NextConfig } from 'next';
import { isKitEnabled } from './src/lib/kit-enabled';
import { privateSamplesOrigin } from './src/mocks/private-samples-origin';

const isProduction = process.env.NODE_ENV === 'production';
// Empty except in `next dev` on a computer with the private samples (src/mocks).
const privateOrigin = privateSamplesOrigin(process.env);

// A staff tool that will hold personal data: never framed, never indexed.
// The full policy with nonces: https://github.com/Mhamad-Raad/real-estate-uplink/issues/48
const contentSecurityPolicy = [
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // The house map loads its tiles, style and fonts from OpenFreeMap and draws in blob workers. The
  // tour viewer fetches panoramas, for now from the sample media origin (`SAMPLE_MEDIA_ORIGIN` in
  // packages/contracts); the real media origin replaces it with uploads (Iteration 3).
  `connect-src 'self' https://tiles.openfreemap.org https://samples.uplink.invalid${privateOrigin === '' ? '' : ` ${privateOrigin}`}`,
  "worker-src 'self' blob:",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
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
    '@uplink/map-style',
    '@uplink/tour-viewer',
  ],
  poweredByHeader: false,
  env: { UPLINK_PRIVATE_SAMPLES_ORIGIN: privateOrigin },
  headers: () => Promise.resolve([{ source: '/:path*', headers: securityHeaders }]),
  // The kit page calls notFound() too, but inside the streamed shell that answers 200. Sending /kit to a
  // path with no page makes it a real 404 before anything renders.
  rewrites: () =>
    Promise.resolve(
      isKitEnabled ? [] : { beforeFiles: [{ source: '/kit', destination: '/kit-is-off' }] },
    ),
};

export default config;
