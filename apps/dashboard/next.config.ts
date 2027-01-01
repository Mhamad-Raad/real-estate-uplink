import type { NextConfig } from 'next';
import { FILE_POLICY } from './src/lib/content-security-policy';
import { isKitEnabled } from './src/lib/kit-enabled';
import { privateSamplesOrigin } from './src/mocks/private-samples-origin';

const isProduction = process.env.NODE_ENV === 'production';

// A staff tool that will hold personal data: never framed, never indexed. The content policy of the
// pages has a nonce per request, so it comes from proxy.ts.
const securityHeaders = [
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
      '@uplink/pano2vr',
      '@uplink/tour-viewer',
    ],
    poweredByHeader: false,
    env: { UPLINK_PRIVATE_SAMPLES_ORIGIN: privateOrigin },
    headers: () =>
      Promise.resolve([
        { source: '/:path*', headers: securityHeaders },
        ...['/_next/static/:path*', '/v1/:path*'].map((source) => ({
          source,
          headers: [{ key: 'Content-Security-Policy', value: FILE_POLICY }],
        })),
      ]),
    // The kit page calls notFound() too, but inside the streamed shell that answers 200. Sending /kit to a
    // path with no page makes it a real 404 before anything renders.
    rewrites: () =>
      Promise.resolve(
        isKitEnabled ? [] : { beforeFiles: [{ source: '/kit', destination: '/kit-is-off' }] },
      ),
  };
};

export default config;
