#!/usr/bin/env node
// Checks a commit message (or any text) against the repo's message rules.
// Usage:
//   node scripts/check-commit-message.mjs <path-to-message-file>   (commit-msg hook)
//   node scripts/check-commit-message.mjs --text "<text>"           (CI: PR title/body)
//   node scripts/check-commit-message.mjs --range origin/main..HEAD (CI: every commit in a PR)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FORBIDDEN = [
  /\bclaude\b/i,
  /\banthropic\b/i,
  /\bco-authored-by\b/i,
  /\bgenerated (with|by)\b/i,
  /\bAI\b|\bLLMs?\b/,
  /\b(ai|llm|agent)[- ](generated|assisted|written)\b/i,
  /\bassistant\b/i,
  /\bchatgpt\b|\bcopilot\b|\bgpt-\d/i,
  /\p{Extended_Pictographic}/u,
];

const MAX_SUBJECT_LENGTH = 72;
const CONVENTIONAL =
  /^(feat|fix|refactor|perf|test|docs|chore|build|ci|revert)(\([a-z0-9-]+\))?!?: \S/;
const SCISSORS = /^# -+ >8 -+$/m;

/** Drops what git itself removes from a message file: comments and the verbose diff. */
function stripComments(text) {
  const [message = ''] = text.split(SCISSORS);
  return message
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n');
}

function check(text, { requireConventional }) {
  const errors = [];
  const body = text.trim();
  const subject = body.split('\n')[0] ?? '';
  if (requireConventional && !subject.startsWith('Merge ')) {
    if (!CONVENTIONAL.test(subject)) errors.push(`Not a Conventional Commit: "${subject}"`);
    if (subject.length > MAX_SUBJECT_LENGTH) {
      errors.push(`Subject is longer than ${MAX_SUBJECT_LENGTH} characters: "${subject}"`);
    }
  }
  for (const pattern of FORBIDDEN) {
    if (pattern.test(body)) errors.push(`Forbidden content matched ${pattern}`);
  }
  return errors;
}

const [mode, value] = process.argv.slice(2);
let failures = [];

if (mode === '--text') {
  failures = check(value ?? '', { requireConventional: false });
} else if (mode === '--range') {
  const shas = execFileSync('git', ['rev-list', value], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  for (const sha of shas) {
    const message = execFileSync('git', ['log', '-1', '--format=%B', sha], { encoding: 'utf8' });
    for (const error of check(message, { requireConventional: true }))
      failures.push(`${sha.slice(0, 7)}: ${error}`);
  }
} else if (mode) {
  failures = check(stripComments(readFileSync(mode, 'utf8')), { requireConventional: true });
} else {
  console.error('Usage: check-commit-message.mjs <file> | --text "<text>" | --range <a..b>');
  process.exit(2);
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`✖ ${failure}`);
  process.exit(1);
}
