// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { applyBrandColors, PANORAMA_COLOR } from '../src/colors.ts';

const libraryCss = createRequire(import.meta.url).resolve('@photo-sphere-viewer/core/index.css');
const ownCss = join(import.meta.dirname, '../src/markers.css');

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

it('is dark, not the white of the library, until the first room is drawn', () => {
  for (const file of [libraryCss, ownCss]) {
    const style = document.createElement('style');
    style.textContent = readFileSync(file, 'utf8');
    document.head.append(style);
  }
  const viewer = document.createElement('div');
  viewer.className = 'psv-container';
  document.body.append(viewer);
  applyBrandColors(document.documentElement);
  const plain = document.createElement('div');
  plain.style.background = PANORAMA_COLOR;
  document.body.append(plain);
  expect(getComputedStyle(viewer).background).toBe(getComputedStyle(plain).background);
});
