// The addresses of sample photos, apart from the sample data and with no imports: an app that only
// asks whether a photo is a sample must not load every sample house with it.

/**
 * Sample media lives on a host that cannot exist (`.invalid` is reserved), so a sample URL never
 * reaches a real server. Apps map sample photos to the files in `apps/mobile/assets/samples`.
 */
export const SAMPLE_MEDIA_ORIGIN = 'https://samples.uplink.invalid';

/** The sample photos in the repo (free Unsplash photos, removed before launch). */
export const SAMPLE_PHOTO_FILES = ['house-1.jpg', 'house-2.jpg', 'house-3.jpg'] as const;
export type SamplePhotoFile = (typeof SAMPLE_PHOTO_FILES)[number];

export const SAMPLE_PHOTO_PATH = `${SAMPLE_MEDIA_ORIGIN}/photos/`;

/** The sample file a URL points at, or undefined for a real photo. */
export const samplePhotoFile = (url: string): SamplePhotoFile | undefined =>
  SAMPLE_PHOTO_FILES.find((file) => url === `${SAMPLE_PHOTO_PATH}${file}`);

const PRIVATE_PHOTO_PATH = `${SAMPLE_MEDIA_ORIGIN}/private/`;

/** The URL a private photo has in the samples. Like every sample URL, it never resolves. */
export const privatePhotoUrl = (key: string, file: string) =>
  `${PRIVATE_PHOTO_PATH}${key}/photos/${file}`;

/**
 * The path of a private photo below the private samples folder (`house-1/photos/photo-1.jpg`),
 * or undefined for any other URL. Apps serve it from the local test tour server.
 */
export const privatePhotoPath = (url: string): string | undefined => {
  if (!url.startsWith(PRIVATE_PHOTO_PATH)) return undefined;
  const path = url.slice(PRIVATE_PHOTO_PATH.length);
  return /^house-\d{1,3}\/photos\/photo-\d{1,2}\.jpg$/.test(path) ? path : undefined;
};
