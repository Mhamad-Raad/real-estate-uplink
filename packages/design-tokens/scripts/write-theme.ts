import { writeFileSync } from 'node:fs';
import { createThemeCss } from '../src/theme-css.ts';

writeFileSync(new URL('../theme.css', import.meta.url), createThemeCss());
