import { describe, expect, it } from 'vitest';
import { folderOfDrop, folderOfFiles, type FolderResult } from './export-folder';
import { fileAt, pickedExport, tilePaths } from './testing';

const [TILE = ''] = tilePaths('node2');
const problemOf = (result: FolderResult) => ('problem' in result ? result.problem : undefined);
const folderOf = (result: FolderResult) => {
  if ('problem' in result) throw new Error(result.problem);
  return result.folder;
};

type Tree = { readonly [name: string]: Tree | string };

const notFound = () => new DOMException('missing', 'NotFoundError');

/** A dropped folder as the browser hands it over: asked for one by one, listed in batches. */
const entry = (tree: Tree | string, name = 'dropped'): FileSystemEntry => {
  if (typeof tree === 'string') {
    const file = new File([tree], name);
    return Object.assign({} as FileSystemFileEntry, {
      isFile: true,
      isDirectory: false,
      name,
      file: (done: (file: File) => void) => {
        done(file);
      },
    });
  }
  const at = (path: string) =>
    path
      .split('/')
      .reduce<Tree | string | undefined>(
        (inside, part) => (typeof inside === 'object' ? inside[part] : undefined),
        tree,
      );
  return Object.assign({} as FileSystemDirectoryEntry, {
    isFile: false,
    isDirectory: true,
    name,
    getFile: (
      path: string,
      _options: unknown,
      done: (found: FileSystemEntry) => void,
      failed: (error: DOMException) => void,
    ) => {
      const found = at(path);
      if (typeof found === 'string') done(entry(found, path));
      else failed(notFound());
    },
    createReader: () => {
      const batches = Object.entries(tree).map(([child, inside]) => [entry(inside, child)]);
      return {
        readEntries: (done: (batch: FileSystemEntry[]) => void) => {
          done(batches.shift() ?? []);
        },
      };
    },
  });
};

describe('a folder picked in the file window', () => {
  it.each(['output', 'my house/output'])('finds the export in %s', async (base) => {
    const folder = folderOf(folderOfFiles(pickedExport(base)));
    expect(folder.panoXml.name).toBe('pano.xml');
    expect(await (await folder.fileAt(TILE))?.text()).toBe(TILE);
    expect(await folder.fileAt('tiles/node9/none.jpg')).toBeUndefined();
  });

  it('takes the export at the top before one below it', () => {
    const files = [...pickedExport('output'), fileAt('output/old/pano.xml', 'old')];
    expect(folderOf(folderOfFiles(files)).panoXml).toBe(files[0]);
  });

  it('refuses a folder with no export, one too deep, and one with two', () => {
    expect(problemOf(folderOfFiles([]))).toBe('no_tour');
    expect(problemOf(folderOfFiles([fileAt('photos/front.jpg', 'x')]))).toBe('no_tour');
    expect(problemOf(folderOfFiles(pickedExport('a/b/c')))).toBe('no_tour');
    const two = [...pickedExport('houses/one'), ...pickedExport('houses/two')];
    expect(problemOf(folderOfFiles(two))).toBe('several_tours');
  });
});

describe('a folder dropped on the page', () => {
  const output = { 'pano.xml': '<tour/>', tiles: { 'a.jpg': 'a' }, 'index.html': 'not ours' };

  it.each([
    ['itself', output],
    ['one level down', { 'read me.txt': 'x', photos: {}, output }],
  ])('finds the export: %s', async (_, tree) => {
    const folder = folderOf(await folderOfDrop([entry(tree)]));
    expect(await folder.panoXml.text()).toBe('<tour/>');
    expect(await (await folder.fileAt('tiles/a.jpg'))?.text()).toBe('a');
    expect(await folder.fileAt('tiles/b.jpg')).toBeUndefined();
    expect(await folder.fileAt('tiles')).toBeUndefined();
  });

  it('refuses files, several folders, and folders without one tour', async () => {
    expect(problemOf(await folderOfDrop([entry('x', 'pano.xml')]))).toBe('not_a_folder');
    expect(problemOf(await folderOfDrop([entry(output), entry(output)]))).toBe('not_a_folder');
    expect(problemOf(await folderOfDrop([null]))).toBe('not_a_folder');
    expect(problemOf(await folderOfDrop([entry({ photos: {} })]))).toBe('no_tour');
    expect(problemOf(await folderOfDrop([entry({ one: output, two: output })]))).toBe(
      'several_tours',
    );
  });
});
