import { configDefaults, defineConfig } from 'vitest/config';

import { define, target } from './build.config.ts';

export default defineConfig({
  define,
  test: {
    exclude: [...configDefaults.exclude, '**/*.browser.test.*'],
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'https://app.hellosign.com',
      },
    },
  },
  build: {
    target,
    lib: {
      entry: 'src/index.ts',
      name: 'DropboxSignEmbedded',
      formats: ['umd'],
      cssFileName: 'styles',
      fileName: () => 'sign-embedded.umd.js',
    },
    sourcemap: true,
  },
});
