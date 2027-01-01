/** Long enough for every browser to have started saving. */
const KEEP_MS = 60_000;

/**
 * Saves bytes the page holds as a file. The address only works inside this page, is not opened (so
 * the content policy needs nothing for it) and is gone a minute later.
 */
export const saveFile = (file: Blob, name: string) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, KEEP_MS);
};
