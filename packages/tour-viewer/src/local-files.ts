/**
 * Files the app hands the page itself, such as the bundled sample rooms, by media URL. Only for
 * URLs the bridge accepted, holding base64 JPEG data URLs, which the page can only draw.
 */
export type LocalFiles = {
  /** False when the page already holds as many files, or as much data, as it takes. */
  readonly add: (url: string, data: string) => boolean;
  /** The file the app gave for this URL, or the URL itself. */
  readonly resolve: (url: string) => string;
};

/** Enough for the largest sample tour many times over, and a bound on the page's memory. */
export const MAX_LOCAL_FILES = 256;
/** All files together, in characters: about 6 MB of pictures. */
export const MAX_LOCAL_CHARACTERS = 8_000_000;

// The same address written two ways (a tile URL is built with `URL`) finds the same file.
const key = (url: string) => new URL(url).href;

export const createLocalFiles = (): LocalFiles => {
  const files = new Map<string, string>();
  let characters = 0;
  return {
    add: (url, data) => {
      const name = key(url);
      const old = files.get(name);
      const total = characters - (old?.length ?? 0) + data.length;
      if (old === undefined && files.size >= MAX_LOCAL_FILES) return false;
      if (total > MAX_LOCAL_CHARACTERS) return false;
      files.set(name, data);
      characters = total;
      return true;
    },
    resolve: (url) => files.get(key(url)) ?? url,
  };
};

/** No files: every URL goes to the network. */
export const NO_LOCAL_FILES: LocalFiles = { add: () => false, resolve: (url) => url };
