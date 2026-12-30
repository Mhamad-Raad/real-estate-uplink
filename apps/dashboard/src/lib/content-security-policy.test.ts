// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { FILE_POLICY, pagePolicy, TOAST_STYLES } from './content-security-policy';

const directivesOf = (policy: string) =>
  Object.fromEntries(
    policy.split('; ').map((directive) => {
      const [name = '', ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );

const page = (isDevelopment = false) =>
  directivesOf(
    pagePolicy({
      nonce: 'abc123',
      isDevelopment,
      media: ['https://media.example.com'],
      uploads: ['https://storage.example.com'],
    }),
  );

/** The whole policy on purpose: a directive removed, added or loosened must fail here. */
const PAGE = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'nonce-abc123'", "'strict-dynamic'"],
  'style-src': ["'self'", "'nonce-abc123'", ...TOAST_STYLES],
  'style-src-attr': ["'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https://media.example.com'],
  'font-src': ["'self'"],
  'connect-src': [
    "'self'",
    'https://tiles.openfreemap.org',
    'https://media.example.com',
    'https://storage.example.com',
  ],
  'worker-src': ["'self'"],
  'frame-src': ["'none'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
};

describe('the policy of a page', () => {
  it('allows our own files, and each outside host only for what it is for', () => {
    expect(page()).toEqual(PAGE);
  });

  it('in development also allows eval and loose styles, and nothing else', () => {
    expect(page(true)).toEqual({
      ...PAGE,
      'script-src': [...PAGE['script-src'], "'unsafe-eval'"],
      'style-src': ["'self'", "'unsafe-inline'"],
    });
  });
});

it('answers that are not pages load nothing but own scripts and the map tiles', () => {
  expect(directivesOf(FILE_POLICY)).toEqual({
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'connect-src': ['https://tiles.openfreemap.org'],
    'base-uri': ["'none'"],
    'form-action': ["'none'"],
    'frame-ancestors': ["'none'"],
  });
});

it('names the style sheet of the installed toast library', () => {
  const file = createRequire(import.meta.url).resolve('sonner');
  const written = /__insertCSS\(("(?:[^"\\]|\\.)*")\)/.exec(readFileSync(file, 'utf8'))?.[1];
  if (written === undefined) throw new Error('sonner adds its styles another way now.');
  const css: unknown = JSON.parse(written);
  const sourceFor = (text: string) =>
    `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
  expect(TOAST_STYLES).toEqual([sourceFor(''), sourceFor(String(css))]);
});
