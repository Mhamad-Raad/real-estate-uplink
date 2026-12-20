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
  /\b(ai|llm)[- ](generated|assisted|written)\b/i,
  /\bchatgpt\b|\bcopilot\b|\bgpt-\d/i,
  /\p{Extended_Pictographic}/u,
];

const CONVENTIONAL =
  /^(feat|fix|refactor|perf|test|docs|chore|build|ci|revert)(\([a-z0-9-]+\))?!?: \S.{0,70}$/;

function stripComments(text) {
  return text
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n')
    .trim();
}

function check(text, { requireConventional }) {
  const errors = [];
  const body = stripComments(text);
  const subject = body.split('\n')[0] ?? '';
  if (requireConventional && !subject.startsWith('Merge ') && !CONVENTIONAL.test(subject)) {
    errors.push(`Subject is not a Conventional Commit under 72 characters: "${subject}"`);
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
  failures = check(readFileSync(mode, 'utf8'), { requireConventional: true });
} else {
  console.error('Usage: check-commit-message.mjs <file> | --text "<text>" | --range <a..b>');
  process.exit(2);
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`✖ ${failure}`);
  process.exit(1);
}
