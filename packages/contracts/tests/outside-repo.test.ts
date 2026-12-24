import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertOutsideRepo } from '../src/samples/outside-repo.ts';

const REFUSED = /outside the repo/;
let root = '';
let main = '';
let worktree = '';

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@test.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    {
      cwd,
      stdio: 'ignore',
    },
  );

beforeAll(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'outside-repo-')));
  main = join(root, 'main');
  mkdirSync(main);
  git(main, 'init', '-q');
  git(main, 'commit', '-q', '--allow-empty', '-m', 'first');
  worktree = join(root, 'elsewhere', 'worktree');
  git(main, 'worktree', 'add', '-q', worktree);
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('assertOutsideRepo', () => {
  it('lets a folder outside every checkout through, even before it exists', () => {
    expect(() => {
      assertOutsideRepo(join(root, 'samples', 'house-1'), worktree);
    }).not.toThrow();
  });

  it('refuses the checkout it runs from and any other work tree', () => {
    expect(() => {
      assertOutsideRepo(join(worktree, 'samples'), worktree);
    }).toThrow(REFUSED);
    expect(() => {
      assertOutsideRepo(join(main, 'samples'), root);
    }).toThrow(REFUSED);
  });

  it('refuses the main checkout when it runs from a worktree, even inside .git', () => {
    expect(() => {
      assertOutsideRepo(join(main, 'ignored', 'samples'), worktree);
    }).toThrow(REFUSED);
    expect(() => {
      assertOutsideRepo(join(main, '.git', 'samples'), worktree);
    }).toThrow(REFUSED);
  });

  it('refuses the main checkout written in other letter case where the disk ignores case', () => {
    const shouted = join(root, 'MAIN', 'samples');
    const ignoresCase = existsSync(join(root, 'MAIN'));
    const check = () => {
      assertOutsideRepo(shouted, worktree);
    };
    if (ignoresCase) expect(check).toThrow(REFUSED);
    else expect(check).not.toThrow();
  });

  it('refuses a relative folder', () => {
    expect(() => {
      assertOutsideRepo('samples', worktree);
    }).toThrow(/absolute/);
  });
});
