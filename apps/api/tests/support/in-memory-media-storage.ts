import type {
  MediaFiles,
  RawFile,
  UploadStorage,
} from '../../src/modules/media/application/ports.ts';
import type { UploadedPart } from '../../src/modules/media/domain/upload-rules.ts';
import { MediaRejection } from '../../src/modules/media/domain/media-errors.ts';
import type { Background } from '../../src/shared/kernel/background.ts';

/** A storage that keeps uploads in memory; `parts` is what the browser has sent. */
export class InMemoryUploadStorage implements UploadStorage {
  readonly uploads = new Map<string, { key: string; contentType: string; parts: UploadedPart[] }>();
  readonly completed: string[] = [];
  readonly #joined = new Map<string, number>();
  readonly aborted: string[] = [];
  #next = 0;
  /** Whether a unit of work is open: storage calls must never run inside one. */
  isInUnitOfWork: () => boolean = () => false;
  /** Runs before each storage call answers, to change the world while the use case waits. */
  whileWaiting: () => void = () => undefined;

  #call() {
    if (this.isInUnitOfWork()) throw new Error('storage called inside a unit of work');
    this.whileWaiting();
  }

  readonly start = (key: string, contentType: string) => {
    this.#call();
    this.#next += 1;
    const uploadId = `upload-${String(this.#next)}`;
    this.uploads.set(uploadId, { key, contentType, parts: [] });
    return Promise.resolve(uploadId);
  };

  readonly signParts = (
    key: string,
    uploadId: string,
    parts: readonly UploadedPart[],
    expires: number,
  ) =>
    Promise.resolve(
      parts.map(({ number, size }) => ({
        number,
        url: `https://storage.invalid/${key}?uploadId=${uploadId}&part=${String(number)}&size=${String(size)}&expires=${String(expires)}`,
      })),
    );

  readonly listParts = (_key: string, uploadId: string) => {
    this.#call();
    return Promise.resolve([...(this.uploads.get(uploadId)?.parts ?? [])]);
  };

  readonly joinedSize = (key: string) => {
    this.#call();
    return Promise.resolve(this.#joined.get(key) ?? null);
  };

  // As in S3, the parts are gone once they are joined.
  readonly complete = (key: string, uploadId: string) => {
    this.#call();
    const parts = this.uploads.get(uploadId)?.parts ?? [];
    this.#joined.set(
      key,
      parts.reduce((total, part) => total + part.size, 0),
    );
    this.uploads.delete(uploadId);
    this.completed.push(uploadId);
    return Promise.resolve();
  };

  readonly abort = (_key: string, uploadId: string) => {
    this.aborted.push(uploadId);
    this.uploads.delete(uploadId);
    return Promise.resolve();
  };

  sendParts(uploadId: string, parts: readonly UploadedPart[]) {
    const upload = this.uploads.get(uploadId);
    if (upload === undefined) throw new Error(`No upload ${uploadId}`);
    upload.parts.push(...parts);
  }
}

/** Both buckets in memory. */
export class InMemoryMediaFiles implements MediaFiles {
  readonly privateObjects = new Map<string, { body: Uint8Array; contentType: string }>();
  readonly publicObjects = new Map<string, { body: Uint8Array; contentType: string }>();
  /** Set to make every read fail, as when storage is down. */
  failReads = false;

  readonly readRaw = (key: string, maxBytes: number): Promise<RawFile> => {
    if (this.failReads) return Promise.reject(new Error('storage is down'));
    const object = this.privateObjects.get(key);
    if (object === undefined || object.body.byteLength > maxBytes) {
      return Promise.reject(new MediaRejection('upload_incomplete'));
    }
    const hex = [...object.body.subarray(0, 32)]
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('');
    return Promise.resolve({ bytes: object.body, sha256: hex.padEnd(64, '0') });
  };

  /** Runs after each public write, to change the world while the worker is busy. */
  afterPublicWrite: () => void = () => undefined;

  readonly writePublic = (key: string, body: Uint8Array, contentType: string) => {
    this.publicObjects.set(key, { body, contentType });
    this.afterPublicWrite();
    return Promise.resolve();
  };

  readonly writePrivate = (key: string, body: Uint8Array, contentType: string) => {
    this.privateObjects.set(key, { body, contentType });
    return Promise.resolve();
  };

  readonly removePrivate = (keys: readonly string[]) => {
    for (const key of keys) this.privateObjects.delete(key);
    return Promise.resolve();
  };

  readonly removePrivatePrefix = (prefix: string) => {
    for (const key of [...this.privateObjects.keys()]) {
      if (key.startsWith(prefix)) this.privateObjects.delete(key);
    }
    return Promise.resolve();
  };

  readonly removePublicPrefix = (prefix: string) => {
    for (const key of [...this.publicObjects.keys()]) {
      if (key.startsWith(prefix)) this.publicObjects.delete(key);
    }
    return Promise.resolve();
  };

  readonly signPrivateDownload = (key: string, fileName: string, expires: number) =>
    Promise.resolve(`https://private.invalid/${key}?name=${fileName}&expires=${String(expires)}`);
}

/** Runs background work at once and keeps it, so tests can wait for it. */
export const inMemoryBackground = () => {
  const running: Promise<void>[] = [];
  const background: Background = {
    run: (_name, work) => {
      running.push(work());
    },
  };
  return { background, settled: () => Promise.all(running) };
};
