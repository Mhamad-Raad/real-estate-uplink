import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themes, typography } from '../src/index.ts';
import { createThemeCss } from '../src/theme-css.ts';

const css = createThemeCss();

describe('theme.css', () => {
  it('is up to date with the tokens', () => {
    const saved = readFileSync(new URL('../theme.css', import.meta.url), 'utf8');
    expect(saved, 'Run: pnpm --filter @uplink/design-tokens generate').toBe(css);
  });

  it('names variables the way Tailwind expects', () => {
    expect(css).toContain('--color-bg-raised: #120F1A;');
    expect(css).toContain('--color-text-2: #C9CAD1;');
    expect(css).toContain('--text-title-1--letter-spacing: -0.02em;');
    expect(css).toContain('--radius-card: 28px;');
  });

  it('changes every color in light mode', () => {
    const light = css.split(":root[data-theme='light'] {")[1]?.split('}')[0] ?? '';
    for (const token of Object.keys(themes.dark.color)) {
      const name = token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      expect(light).toContain(`--color-${name.replace(/([a-z])(\d)/, '$1-$2')}:`);
    }
  });
});

describe('Arabic-script text', () => {
  const styles = Object.entries(typography.arabic);

  it.each(styles)('%s has no letter spacing or uppercase', (_name, style) => {
    expect(style.letterSpacing).toBe(0);
    expect(style.uppercase).toBe(false);
  });
});
