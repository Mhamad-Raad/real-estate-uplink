// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { FILE_POLICY, pagePolicy, TOAST_STYLES } from './content-security-policy';

const directivesOf = (policy: string) =>
  new Map(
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

describe('the policy of a page', () => {
  it('runs only scripts with the nonce, and what they load', () => {
    expect(page().get('script-src')).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(page().get('object-src')).toEqual(["'none'"]);
    expect(page().get('base-uri')).toEqual(["'self'"]);
  });

  it('takes style sheets from us, with the nonce, or the toast one', () => {
    expect(page().get('style-src')).toEqual(["'self'", "'nonce-abc123'", ...TOAST_STYLES]);
  });

  it('shows media from its host, and uploads only by request', () => {
    expect(page().get('img-src')).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://media.example.com',
    ]);
    expect(page().get('connect-src')).toEqual([
      "'self'",
      'https://tiles.openfreemap.org',
      'https://media.example.com',
      'https://storage.example.com',
    ]);
  });

  it('is never framed, and has no wildcard or open scheme', () => {
    expect(page().get('frame-ancestors')).toEqual(["'none'"]);
    const sources = [...page().values()].flat();
    expect(sources.filter((source) => source.includes('*'))).toEqual([]);
    expect(sources).not.toContain('https:');
    expect(sources).not.toContain('http:');
  });

  it('allows eval and loose styles in development only', () => {
    const loose = (isDevelopment: boolean) =>
      ["'unsafe-eval'", "'unsafe-inline'"].map((source) =>
        ['script-src', 'style-src'].some((name) => page(isDevelopment).get(name)?.includes(source)),
      );
    expect(loose(false)).toEqual([false, false]);
    expect(loose(true)).toEqual([true, true]);
  });
});

it('answers that are not pages load nothing but the map tiles', () => {
  const policy = directivesOf(FILE_POLICY);
  expect(policy.get('default-src')).toEqual(["'none'"]);
  expect(policy.get('connect-src')).toEqual(['https://tiles.openfreemap.org']);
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
