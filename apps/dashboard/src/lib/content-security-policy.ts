import { OPENFREEMAP } from '@uplink/map-style';

/** Where the pages may load media from and upload it to, as sources of the policy. */
export type MediaSources = {
  /** House photos and panoramas. */
  readonly media: readonly string[];
  /** Signed upload links. */
  readonly uploads: readonly string[];
};

type PagePolicy = MediaSources & {
  /** New for every request; Next.js reads it from the policy and puts it on its own tags. */
  readonly nonce: string;
  readonly isDevelopment: boolean;
};

/**
 * The toast library (sonner) adds one style sheet itself and takes no nonce, so the policy names its
 * content: first empty, as it goes into the page before its text, then whole. A test reads the
 * installed version and gives the new value after an update.
 */
export const TOAST_STYLES = [
  "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='",
  "'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY='",
] as const;

const policyOf = (directives: Readonly<Record<string, readonly string[]>>) =>
  Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(' '))
    .join('; ');

/** What a dashboard page may load. What each source is for: docs/DECISIONS.md (#48). */
export const pagePolicy = ({ nonce, isDevelopment, media, uploads }: PagePolicy) =>
  policyOf({
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // React rebuilds server stack traces with eval, in development only.
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    // The development overlay adds styles without a nonce, and a nonce would switch 'unsafe-inline' off.
    'style-src': isDevelopment
      ? ["'self'", "'unsafe-inline'"]
      : ["'self'", `'nonce-${nonce}'`, ...TOAST_STYLES],
    // `style="..."` in the server's HTML (next/image, the charts, the logo). Not style sheets.
    'style-src-attr': ["'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...media],
    'font-src': ["'self'"],
    'connect-src': ["'self'", OPENFREEMAP, ...media, ...uploads],
    'worker-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  });

/**
 * For answers that are not pages: the built files and the staff API. The map's worker is one of the
 * built files and follows the policy it is served with, so its tiles are allowed here too.
 */
export const FILE_POLICY = policyOf({
  'default-src': ["'none'"],
  'script-src': ["'self'"],
  'connect-src': [OPENFREEMAP],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
  'frame-ancestors': ["'none'"],
});
