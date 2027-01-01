import { mediaUrlParts, mediaUrlSchema } from '@uplink/contracts';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const OUT_DIR = 'dist';
const SCRIPT = /<script type="module"[^>]*>([\s\S]*?)<\/script>/g;
// Test panoramas are served over http from this computer (see scripts/serve-test-tour.ts).
const THIS_COMPUTER = 'http://127.0.0.1:* http://localhost:* http://10.0.2.2:*';

/**
 * The computer whose API the app talks to over plain http, by its address on the local network
 * (`EXPO_PUBLIC_API_URL`, see apps/mobile/src/lib/api-url.ts). A page policy cannot name a range of
 * addresses, so only this one is let in.
 */
const apiComputer = () => {
  const url = process.env.EXPO_PUBLIC_API_URL ?? '';
  const parts = mediaUrlSchema.safeParse(url).success ? mediaUrlParts(url) : undefined;
  return parts === undefined || parts.isHttps ? '' : ` http://${parts.host}:*`;
};

/** Lets the page run only its own script, by hash, instead of any inline script. */
const withPolicy = (html: string, allowsLocalMedia: boolean) => {
  const scripts = [...html.matchAll(SCRIPT)].map(([, body = '']) => body);
  if (scripts.length !== 1)
    throw new Error(`Expected one inlined script, found ${String(scripts.length)}.`);
  const hash = createHash('sha256')
    .update(scripts[0] ?? '')
    .digest('base64');
  const page = html
    .replace('__SCRIPT_SOURCE__', `'sha256-${hash}'`)
    .replaceAll('__LOCAL_MEDIA__', allowsLocalMedia ? `${THIS_COMPUTER}${apiComputer()}` : '')
    .replaceAll(' ;', ';');
  if (/__(SCRIPT_SOURCE|LOCAL_MEDIA)__/.test(page))
    throw new Error('A page policy placeholder was left.');
  return page;
};

/** The mobile app imports the page as a string, so Metro bundles it with the rest of the code. */
const asModule = (allowsLocalMedia: boolean): Plugin => ({
  name: 'uplink-webview-module',
  apply: 'build',
  enforce: 'post',
  // Runs after the single-file plugin, which inlines the scripts and styles at the same stage.
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('The build made no index.html.');
      const html = withPolicy(String(page.source), allowsLocalMedia);
      page.source = html;
      this.emitFile({
        type: 'asset',
        fileName: 'webview-html.js',
        // The app refuses a team page in a store build (see TourView).
        source: `export default ${JSON.stringify(html)};\nexport const allowsLocalMedia = ${String(allowsLocalMedia)};\n`,
      });
    },
  },
});

// Team builds (the kit on, as in apps/mobile/app.config.ts) and `--mode team` (debug builds) also
// load test panoramas from this computer; store builds load https only.
const allowsLocalMediaIn = (mode: string) =>
  mode === 'team' || process.env.EXPO_PUBLIC_SHOW_KIT === '1';

export default defineConfig(({ mode }) => ({
  root: 'webview',
  base: './',
  build: {
    outDir: `../${OUT_DIR}`,
    emptyOutDir: true,
    target: 'es2020',
    reportCompressedSize: false,
  },
  plugins: [viteSingleFile(), asModule(allowsLocalMediaIn(mode))],
}));
