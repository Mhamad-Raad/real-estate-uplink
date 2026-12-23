/**
 * Files the app hands the page itself, such as the bundled sample rooms, by media URL. Only for
 * URLs the bridge accepted, holding base64 JPEG data URLs, which the page can only draw.
 */
export type LocalFiles = {
  /** False when the page already holds as many files as it takes. */
  readonly add: (url: string, data: string) => boolean;
  /** The file the app gave for this URL, or the URL itself. */
  readonly resolve: (url: string) => string;
};

/** Enough for the largest sample tour many times over, and a bound on the page's memory. */
export const MAX_LOCAL_FILES = 256;

// The same address written two ways (a tile URL is built with `URL`) finds the same file.
const key = (url: string) => new URL(url).href;

export const createLocalFiles = (): LocalFiles => {
  const files = new Map<string, string>();
  return {
    add: (url, data) => {
      const name = key(url);
      if (!files.has(name) && files.size >= MAX_LOCAL_FILES) return false;
      files.set(name, data);
      return true;
    },
    resolve: (url) => files.get(key(url)) ?? url,
  };
};

/** No files: every URL goes to the network. */
export const NO_LOCAL_FILES: LocalFiles = { add: () => false, resolve: (url) => url };
