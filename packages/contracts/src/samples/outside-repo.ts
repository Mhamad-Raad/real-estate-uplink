/**
 * Private sample houses (real tours and photos) are never committed, so the code that reads or
 * writes them refuses any folder inside a git work tree, inside this repository's main checkout
 * (when running from a worktree of it) or inside the checkout the code runs from. For Node only.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** The real path of a folder that may not exist yet: its nearest existing ancestor, resolved. */
const realPathOf = (folder: string) => {
  const missing: string[] = [];
  let at = resolve(folder);
  while (!existsSync(at) && dirname(at) !== at) {
    missing.unshift(basename(at));
    at = dirname(at);
  }
  return { ancestor: realpathSync.native(at), path: join(realpathSync.native(at), ...missing) };
};

/** Git's answer, or undefined when the folder is not in a repository. */
const git = (cwd: string, args: readonly string[]) => {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  if (result.error) throw new Error('git is needed to check that a folder is outside the repo.');
  return result.status === 0 ? result.stdout.trim() : undefined;
};

const isWithin = (folder: string, path: string) => {
  const between = relative(folder, path);
  return (
    between === '' || (between !== '..' && !between.startsWith(`..${sep}`) && !isAbsolute(between))
  );
};

/** The checkouts `from` belongs to: its own work tree and the main checkout of its repository. */
const checkoutsOf = (from: string) => {
  const commonDir = git(from, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const topLevel = git(from, ['rev-parse', '--show-toplevel']);
  return [commonDir && dirname(commonDir), topLevel]
    .filter((folder): folder is string => folder !== undefined && existsSync(folder))
    .map((folder) => realpathSync.native(folder));
};

/**
 * Throws when `folder` is inside a git work tree or inside the checkouts of `from` (by default the
 * folder the process runs in). Paths are compared after resolving links and letter case.
 */
export const assertOutsideRepo = (folder: string, from: string = process.cwd()) => {
  if (!isAbsolute(folder)) throw new Error('Give the private samples folder as an absolute path.');
  const { ancestor, path } = realPathOf(folder);
  const inWorkTree = git(ancestor, ['rev-parse', '--is-inside-work-tree']) === 'true';
  if (inWorkTree || checkoutsOf(from).some((checkout) => isWithin(checkout, path))) {
    throw new Error('Keep private samples outside the repo: they are never committed.');
  }
};
