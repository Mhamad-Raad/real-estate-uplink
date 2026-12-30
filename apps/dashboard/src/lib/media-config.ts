import 'server-only';
import { sampleMediaSources } from '@/mocks/sample-media-sources';
import { apiMode } from './api-config';
import type { MediaSources } from './content-security-policy';

/** The API's own names and local values (`apps/api/src/config/env.ts`), so one value sets both. */
const LOCAL = {
  MEDIA_PUBLIC_ORIGIN: 'http://127.0.0.1:59000/uplink-media-public',
  S3_ENDPOINT: 'http://127.0.0.1:59000',
} as const;

type Setting = keyof typeof LOCAL;

/** These would end a source or a directive and let a setting write its own policy. */
const ENDS_A_SOURCE = /[\s;,'"*]/;

const addressOf = (name: Setting) => {
  const value = process.env[name];
  const isProduction = process.env.NODE_ENV === 'production';
  if (value === undefined || value === '') {
    if (isProduction) throw new Error(`${name} is not set. The dashboard needs the API's value.`);
    return new URL(LOCAL[name]);
  }
  const url = URL.parse(value);
  const isWeb = url?.protocol === 'https:' || (url?.protocol === 'http:' && !isProduction);
  const isPlain =
    url?.username === '' && url.password === '' && url.search === '' && url.hash === '';
  if (url === null || !isWeb || !isPlain || ENDS_A_SOURCE.test(value)) {
    throw new Error(`${name} must be a web address without a query (https in production).`);
  }
  return url;
};

/** The bucket's folder when the address has one: a path ending in a slash covers what is under it. */
const folderOf = ({ origin, pathname }: URL) =>
  pathname === '/' ? origin : `${origin}${pathname.replace(/\/*$/, '/')}`;

/**
 * Where photos and panoramas come from (`MEDIA_PUBLIC_ORIGIN`) and where signed uploads go
 * (`S3_ENDPOINT`), read per request like the API's address. On sample data there is neither.
 */
export const mediaSources = (): MediaSources => {
  const samples = sampleMediaSources();
  if (apiMode() === 'sample') return { media: samples, uploads: [] };
  return {
    media: [folderOf(addressOf('MEDIA_PUBLIC_ORIGIN')), ...samples],
    uploads: [addressOf('S3_ENDPOINT').origin],
  };
};

/**
 * Checked once when the server starts. With a missing or odd setting the server stays up, but
 * answers every request with a 500 and logs which one it is.
 */
export const assertMediaConfig = () => {
  mediaSources();
};
