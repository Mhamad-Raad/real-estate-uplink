/** A Pano2VR output folder: its description, and any other file only when it is asked for. */
export type ExportFolder = {
  readonly panoXml: File;
  readonly fileAt: (path: string) => Promise<File | undefined>;
};

export type FolderProblem = 'no_tour' | 'several_tours' | 'not_a_folder';

export type FolderResult = { readonly folder: ExportFolder } | { readonly problem: FolderProblem };

const DESCRIPTION = 'pano.xml';

/**
 * The export among the files of a folder picked in the file window: at the top of it, or in the one
 * folder below that has it. Only names are looked at here; the browser reads a file when we do.
 */
export const folderOfFiles = (files: readonly File[]): FolderResult => {
  const byPath = new Map(files.map((file) => [file.webkitRelativePath, file]));
  const found = [...byPath].filter(([path]) => {
    const names = path.split('/');
    return names.at(-1) === DESCRIPTION && (names.length === 2 || names.length === 3);
  });
  const top = found.find(([path]) => path.split('/').length === 2);
  const [first, second] = top === undefined ? found : [top];
  if (first === undefined) return { problem: 'no_tour' };
  if (second !== undefined) return { problem: 'several_tours' };
  const [path, panoXml] = first;
  const base = path.slice(0, -DESCRIPTION.length);
  return { folder: { panoXml, fileAt: (name) => Promise.resolve(byPath.get(`${base}${name}`)) } };
};

const isMissing = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === 'NotFoundError' || error.name === 'TypeMismatchError');

const isDirectory = (entry: FileSystemEntry): entry is FileSystemDirectoryEntry =>
  entry.isDirectory;
const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile;

const fileIn = async (directory: FileSystemDirectoryEntry, path: string) => {
  try {
    const entry = await new Promise<FileSystemEntry>((resolve, reject) => {
      directory.getFile(path, {}, resolve, reject);
    });
    return isFile(entry)
      ? await new Promise<File>((...done) => {
          entry.file(...done);
        })
      : undefined;
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
};

/** Everything directly in a folder; the browser hands it over in batches until an empty one. */
const entriesOf = async (directory: FileSystemDirectoryEntry) => {
  const reader = directory.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) return all;
    all.push(...batch);
  }
};

const exportIn = async (directory: FileSystemDirectoryEntry): Promise<ExportFolder | undefined> => {
  const panoXml = await fileIn(directory, DESCRIPTION);
  return panoXml && { panoXml, fileAt: (path) => fileIn(directory, path) };
};

/** The same for a folder dropped on the page, given as what the browser says was dropped. */
export const folderOfDrop = async (
  dropped: readonly (FileSystemEntry | null)[],
): Promise<FolderResult> => {
  const [entry, ...others] = dropped;
  if (!entry || others.length > 0 || !isDirectory(entry)) return { problem: 'not_a_folder' };
  const top = await exportIn(entry);
  if (top !== undefined) return { folder: top };
  const below = (await entriesOf(entry)).filter(isDirectory);
  const [first, second] = (await Promise.all(below.map(exportIn))).filter(
    (folder) => folder !== undefined,
  );
  if (first === undefined) return { problem: 'no_tour' };
  return second === undefined ? { folder: first } : { problem: 'several_tours' };
};

/** Whether this browser can pick a whole folder; most phones cannot. */
export const canPickFolders = () => 'webkitdirectory' in HTMLInputElement.prototype;
