import type { ImageProcessor } from '../../src/modules/media/application/ports.ts';
import type { Media } from '../../src/modules/media/domain/media.ts';
import { MediaRejection } from '../../src/modules/media/domain/media-errors.ts';
import { sha256Text } from '../../src/modules/tours/infrastructure/hash-text.ts';
import { createFileUseCases, createFileWorkerJobs } from '../../src/media-wiring.ts';
import { InMemoryMediaStore } from './in-memory-media.ts';
import {
  inMemoryBackground,
  InMemoryMediaFiles,
  InMemoryUploadStorage,
} from './in-memory-media-storage.ts';
import { InMemoryTourStore } from './in-memory-tours.ts';
import { memoryLogger } from './logger.ts';
import { LISTING_ID, MEDIA_AT, mediaOf } from './media-fixtures.ts';

const encoded = (label: string) => ({
  body: new TextEncoder().encode(label),
  contentType: 'image/jpeg',
});

/**
 * Stands in for sharp: answers the size it is told, writes one small file per output, and
 * refuses a file whose bytes start with "BROKEN" as unreadable.
 */
export class FakeImageProcessor implements ImageProcessor {
  size = { width: 3000, height: 2000 };

  #check(bytes: Uint8Array) {
    if (new TextDecoder().decode(bytes).includes('BROKEN')) {
      throw new MediaRejection('image_unreadable', { cause: new Error('bad marker') });
    }
  }

  readonly inspect = (bytes: Uint8Array) => {
    this.#check(bytes);
    return Promise.resolve(this.size);
  };

  readonly photo: ImageProcessor['photo'] = (bytes, widths) => {
    this.#check(bytes);
    const formats = [
      ['avif', 'image/avif'],
      ['webp', 'image/webp'],
      ['jpeg', 'image/jpeg'],
    ] as const;
    const outputs = widths.flatMap((width) =>
      formats.map(([format, contentType]) => ({
        width,
        format,
        contentType,
        body: encoded(`${format}-${String(width)}`).body,
      })),
    );
    return Promise.resolve({ outputs, placeholder: 'AAAA' });
  };

  readonly panorama: ImageProcessor['panorama'] = async (bytes, plan, _max, write) => {
    this.#check(bytes);
    await write('base.jpg', encoded('base'));
    await write('low.jpg', encoded('low'));
    for (const [level] of plan.levels.entries()) {
      await write(`tiles/${String(level)}/0_0.jpg`, encoded(`tile-${String(level)}`));
    }
  };

  readonly roomPack: ImageProcessor['roomPack'] = async (pack, _facts, write) => {
    this.#check(pack);
    for (const path of ['base.jpg', 'low.jpg', 'tiles/0/0_0.jpg', 'tiles/1/0_0.jpg']) {
      await write(path, encoded(path));
    }
  };

  readonly documentImage = (bytes: Uint8Array) => {
    this.#check(bytes);
    return Promise.resolve(encoded('scan'));
  };
}

/** The media and tour use cases and worker jobs on in-memory adapters, with one draft house. */
export const inMemoryMedia = () => {
  const store = new InMemoryMediaStore();
  store.addListing({ id: LISTING_ID });
  const storage = new InMemoryUploadStorage();
  storage.isInUnitOfWork = store.isInUnitOfWork;
  const log = memoryLogger();
  const files = new InMemoryMediaFiles();
  const images = new FakeImageProcessor();
  const { background, settled } = inMemoryBackground();
  const time = { now: MEDIA_AT };
  const clock = { now: () => time.now };
  store.now = clock.now;
  const tourStore = new InMemoryTourStore(store, clock.now);
  const dependencies = {
    media: store.media,
    listings: store.listings,
    storage,
    files,
    jobs: store.jobs,
    audit: store.audit,
    transactions: store.transactions,
    clock,
    background,
    tours: tourStore.tours,
    imports: tourStore.imports,
    hashText: sha256Text,
  };
  const fileUseCases = createFileUseCases(dependencies);
  return {
    store,
    tourStore,
    storage,
    files,
    images,
    settled,
    log,
    time,
    /** Both modules' use cases, as `createUseCases` takes them. */
    fileUseCases,
    useCases: fileUseCases.media,
    tours: fileUseCases.tours,
    worker: createFileWorkerJobs({ ...dependencies, images, logger: log.logger }),
  };
};

export const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
export const PDF_HEAD = [...new TextEncoder().encode('%PDF-1.7')];
/** A file that starts with these bytes. */
export const bodyOf = (head: readonly number[], rest = 'image data') =>
  Uint8Array.from([...head, ...new TextEncoder().encode(rest)]);

/** A file sent and waiting for the worker, with its upload in the private bucket. */
export const queued = (
  env: ReturnType<typeof inMemoryMedia>,
  changes: Partial<Media>,
  body: Uint8Array,
) => {
  const media = mediaOf({ status: 'processing', width: null, height: null, ...changes });
  env.store.addMedia(media);
  env.files.privateObjects.set(media.storageKey, { body, contentType: 'application/octet-stream' });
  return media;
};
