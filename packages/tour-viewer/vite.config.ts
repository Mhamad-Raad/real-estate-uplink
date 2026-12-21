import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const OUT_DIR = 'dist';

/** The mobile app imports the page as a string, so Metro bundles it with the rest of the code. */
const asModule = (): Plugin => ({
  name: 'uplink-webview-module',
  apply: 'build',
  enforce: 'post',
  // Runs after the single-file plugin, which inlines the scripts and styles at the same stage.
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('The build made no index.html.');
      this.emitFile({
        type: 'asset',
        fileName: 'webview-html.js',
        source: `export default ${JSON.stringify(String(page.source))};\n`,
      });
    },
  },
});

export default defineConfig({
  root: 'webview',
  base: './',
  build: {
    outDir: `../${OUT_DIR}`,
    emptyOutDir: true,
    target: 'es2020',
    reportCompressedSize: false,
  },
  plugins: [viteSingleFile(), asModule()],
});
