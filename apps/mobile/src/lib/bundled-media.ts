/** Pictures that ship inside the app, looked up by the URL the API gives for them. */
export type BundledMedia = {
  /** What `expo-image` loads for a photo in the app, or undefined for one on our media host. */
  readonly photo: (url: string) => number | undefined;
  /** A tour picture as a data URL, or undefined for one on our media host. */
  readonly tourPicture: (url: string) => string | undefined;
};

const NONE: BundledMedia = { photo: () => undefined, tourPicture: () => undefined };

let provided = NONE;

/**
 * Called once, where the app picks its API: the sample API's pictures are in the app. Without it
 * every picture comes from the media host, as with the real API.
 */
export const provideBundledMedia = (media: BundledMedia) => {
  provided = media;
};

export const bundledMedia = (): BundledMedia => provided;
