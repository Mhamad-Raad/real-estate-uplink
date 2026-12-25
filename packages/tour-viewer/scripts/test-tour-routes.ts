/**
 * What the test tour server answers, kept apart from the server so every rule has a test. It
 * serves only to this computer (and the Android emulator), and private sample files only to
 * pages on this computer.
 */
import { isAbsolute, join, normalize, relative, sep } from 'node:path';

export type Folders = {
  /** The generated test tour. */
  readonly testTour: string;
  /** The private sample houses, outside the repo, when this computer has them. */
  readonly privateSamples: string | undefined;
};

export type TestTourRequest = {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly host: string | undefined;
  readonly origin: string | undefined;
};

export type Answer =
  | { readonly kind: 'refuse'; readonly status: 403 | 404 }
  | {
      readonly kind: 'file';
      readonly file: string;
      /** The folder the file must stay inside once links are resolved. */
      readonly root: string;
      readonly headers: Readonly<Record<string, string>>;
    };

const PUBLIC_PATH = /^\/[a-z0-9-]+\/(base\.jpg|tiles\/\d+\/\d+_\d+\.jpg)$/;
// Room images and photos only: tour.json, facts.json and the full panoramas are never served.
const PRIVATE_PATH =
  /^\/private(\/house-\d{1,3}\/(?:rooms\/room-\d{1,3}\/(?:base\.jpg|tiles\/\d\/\d{1,3}_\d{1,3}\.jpg)|photos\/photo-\d{1,2}\.jpg))$/;
// 10.0.2.2 is this computer as the Android emulator sees it.
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '10.0.2.2'] as const;
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d{1,5})?$/;

/** True when `path` is inside `folder` (both already resolved). */
export const isInside = (folder: string, path: string) => {
  const between = relative(folder, path);
  return (
    between !== '' && between !== '..' && !between.startsWith(`..${sep}`) && !isAbsolute(between)
  );
};

export const isLocalHost = (host: string | undefined, port: number) =>
  LOCAL_HOSTS.some((name) => host === `${name}:${String(port)}`);

export const isLocalOrigin = (origin: string) => LOCAL_ORIGIN.test(origin);

type Route = { readonly file: string; readonly root: string; readonly isPrivate: boolean };

const routeIn = (root: string, path: string, isPrivate: boolean): Route | undefined => {
  const file = normalize(join(root, path));
  return isInside(root, file) ? { file, root, isPrivate } : undefined;
};

/** The file a URL asks for, or undefined for anything this server does not serve. */
export const routeFor = (url: string | undefined, folders: Folders): Route | undefined => {
  const path = new URL(url ?? '/', 'http://localhost').pathname;
  if (PUBLIC_PATH.test(path)) return routeIn(folders.testTour, path, false);
  const privatePath = PRIVATE_PATH.exec(path)?.[1];
  if (privatePath === undefined || folders.privateSamples === undefined) return undefined;
  return routeIn(folders.privateSamples, privatePath, true);
};

const headersFor = (isPrivate: boolean, origin: string | undefined): Record<string, string> => ({
  'Content-Type': 'image/jpeg',
  Vary: 'Origin',
  ...(isPrivate
    ? {
        // Real houses stay out of every cache; pages on this computer may read them.
        'Cache-Control': 'no-store',
        ...(origin !== undefined && { 'Access-Control-Allow-Origin': origin }),
      }
    : {
        // Like the real media host: files never change under the same name.
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
      }),
});

export const answerFor = (request: TestTourRequest, folders: Folders, port: number): Answer => {
  if (!isLocalHost(request.host, port)) return { kind: 'refuse', status: 403 };
  const route = request.method === 'GET' ? routeFor(request.url, folders) : undefined;
  if (route === undefined) return { kind: 'refuse', status: 404 };
  const { origin } = request;
  if (route.isPrivate && origin !== undefined && !isLocalOrigin(origin)) {
    return { kind: 'refuse', status: 403 };
  }
  return {
    kind: 'file',
    file: route.file,
    root: route.root,
    headers: headersFor(route.isPrivate, origin),
  };
};
