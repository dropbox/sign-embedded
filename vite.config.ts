import { defineConfig } from 'vitest/config';

import packageJson from './package.json' with { type: 'json' };

export default defineConfig({
  define: {
    __PKG_NAME__: JSON.stringify(packageJson.name),
    __PKG_VERSION__: JSON.stringify(packageJson.version),
  },
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'https://app.hellosign.com',
      },
    },
  },
  build: {
    // baseline-widely-available for 2026
    target: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
    lib: {
      entry: 'src/index.ts',
      name: 'DropboxSignEmbedded',
      formats: ['es', 'umd'],
      cssFileName: 'styles',
      fileName: (format) => (format === 'es' ? 'sign-embedded.js' : 'sign-embedded.umd.js'),
    },
    sourcemap: true,
  },
});
