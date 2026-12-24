import { resolve, sep } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

/** Client tours and photos are never committed, so these scripts only write outside the repo. */
export const assertOutsideRepo = (folder: string) => {
  if (`${resolve(folder)}${sep}`.startsWith(`${REPO_ROOT}${sep}`)) {
    throw new Error('Write client tours outside the repo: they are never committed.');
  }
};
