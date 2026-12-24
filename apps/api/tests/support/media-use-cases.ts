import type { ImageProcessor } from '../../src/modules/media/application/ports.ts';
import {
  createMediaUseCases,
  createMediaWorkerJobs,
} from '../../src/modules/media/application/media-use-cases.ts';
import { MediaRejection } from '../../src/modules/media/domain/media-errors.ts';
import { InMemoryMediaStore } from './in-memory-media.ts';
import {
  inMemoryBackground,
  InMemoryMediaFiles,
  InMemoryUploadStorage,
} from './in-memory-media-storage.ts';
import { LISTING_ID, MEDIA_AT } from './media-fixtures.ts';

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
      throw new MediaRejection('image_unreadable');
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

  readonly documentImage = (bytes: Uint8Array) => {
    this.#check(bytes);
    return Promise.resolve(encoded('scan'));
  };
}

/** The media use cases and worker jobs on in-memory adapters, with one draft house. */
export const inMemoryMedia = () => {
  const store = new InMemoryMediaStore();
  store.addListing({ id: LISTING_ID });
  const storage = new InMemoryUploadStorage();
  const files = new InMemoryMediaFiles();
  const images = new FakeImageProcessor();
  const { background, settled } = inMemoryBackground();
  const time = { now: MEDIA_AT };
  const clock = { now: () => time.now };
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
  };
  return {
    store,
    storage,
    files,
    images,
    settled,
    time,
    useCases: createMediaUseCases(dependencies),
    worker: createMediaWorkerJobs({ ...dependencies, images }),
  };
};
