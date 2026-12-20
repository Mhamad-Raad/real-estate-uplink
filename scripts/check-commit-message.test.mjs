import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./check-commit-message.mjs', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'commit-message-'));
after(() => rmSync(folder, { recursive: true }));

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args]).status;
const checkText = (text) => run('--text', text);
const checkCommit = (message) => {
  const file = join(folder, 'message');
  writeFileSync(file, message);
  return run(file);
};

const subjectOf = (length) => 'feat(mobile): '.padEnd(length, 'x');

describe('commit subject', () => {
  for (const subject of [
    'feat: add the home screen',
    'fix(api)!: reject bad prices',
    subjectOf(72),
  ]) {
    it(`accepts "${subject}"`, () => assert.equal(checkCommit(subject), 0));
  }

  for (const subject of ['Add the home screen', 'feat add screen', 'feat:', subjectOf(73)]) {
    it(`rejects "${subject}"`, () => assert.equal(checkCommit(subject), 1));
  }
});

describe('banned words', () => {
  for (const text of [
    'Written by AI',
    'Uses an LLM',
    'Thanks to the assistant',
    'agent-generated code',
    'Made with Claude',
    'Co-Authored-By: Someone <someone@example.com>',
    'Generated with a tool',
    'Done 🤖',
    '## Notes on AI',
  ]) {
    it(`rejects "${text}"`, () => {
      assert.equal(checkText(text), 1);
      assert.equal(checkCommit(`feat: add screen\n\nx ${text}`), 1);
    });
  }

  for (const text of [
    'Update the agent rules',
    'Retry failed emails',
    'Wait for the main thread',
  ]) {
    it(`accepts "${text}"`, () => assert.equal(checkText(text), 0));
  }
});

describe('text that git removes from the message', () => {
  it('ignores comments', () => {
    assert.equal(checkCommit('feat: add screen\n# On branch feat/AI'), 0);
  });

  it('ignores the diff shown by a verbose commit', () => {
    const scissors = '# ------------------------ >8 ------------------------';
    assert.equal(checkCommit(`feat: add screen\n${scissors}\n+ an AI line`), 0);
  });
});

it('explains its usage when called with nothing', () => assert.equal(run(), 2));
