import type { NextConfig } from 'next';
import { isKitEnabled } from './src/lib/kit-enabled';
import { privateSamplesOrigin } from './src/mocks/private-samples-origin';

const isProduction = process.env.NODE_ENV === 'production';

// A staff tool that will hold personal data: never framed, never indexed.
// The full policy with nonces: https://github.com/Mhamad-Raad/real-estate-uplink/issues/48
const contentSecurityPolicy = (privateOrigin: string) =>
  [
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // The staff API is served from this origin (`/v1/staff/*`, passed on to the API by the server),
    // so 'self' covers it and the API host is never listed.
    // The house map loads its tiles, style and fonts from OpenFreeMap and draws in blob workers. The
    // tour viewer fetches panoramas, for now from the sample media origin (`SAMPLE_MEDIA_ORIGIN` in
    // packages/contracts); the real media origin replaces it with uploads (Iteration 3).
    `connect-src 'self' https://tiles.openfreemap.org https://samples.uplink.invalid${privateOrigin === '' ? '' : ` ${privateOrigin}`}`,
    "worker-src 'self' blob:",
  ].join('; ');

const securityHeaders = (privateOrigin: string) => [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy(privateOrigin) },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  ...(isProduction
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]
    : []),
];

/**
 * `phase` says whether this is `next dev`, a build or a production server. The private sample
 * houses are only ever read in `next dev` (src/mocks/private-samples-origin.ts), so a build bakes
 * in an empty origin and drops their loader.
 */
const config = (phase: string): NextConfig => {
  const privateOrigin = privateSamplesOrigin(process.env, phase);
  return {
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
    headers: () =>
      Promise.resolve([{ source: '/:path*', headers: securityHeaders(privateOrigin) }]),
    // The kit page calls notFound() too, but inside the streamed shell that answers 200. Sending /kit to a
    // path with no page makes it a real 404 before anything renders.
    rewrites: () =>
      Promise.resolve(
        isKitEnabled ? [] : { beforeFiles: [{ source: '/kit', destination: '/kit-is-off' }] },
      ),
  };
};

export default config;
