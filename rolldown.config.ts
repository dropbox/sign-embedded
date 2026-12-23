import { defineConfig } from 'rolldown';
import { dts } from 'rolldown-plugin-dts';

import { define, target } from './build.config.ts';

export default defineConfig([
  {
    input: { index: 'src/index.ts', react: 'src/react/index.ts' },
    output: {
      dir: 'dist',
      format: 'es',
    },
    plugins: [
      dts({ dtsOnly: true }),
      {
        // Lets TypeScript resolve `import '@dropbox/sign-embedded/styles.css'` under
        // `noUncheckedSideEffectImports`, which is on by default in TypeScript 6+.
        name: 'styles-declaration',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'styles.css.d.ts', source: 'export {};\n' });
        },
      },
    ],
  },
  {
    // Both ESM entries must use the same session code and viewport registry.
    input: { 'sign-embedded': 'src/index.ts', react: 'src/react/index.ts' },
    external: ['react', 'react-dom'],
    checks: { moduleLevelDirective: false },
    moduleTypes: { '.css': 'empty' }, // Vite emits the stylesheet with the UMD bundle.
    transform: {
      // Node ESM cannot resolve React 17's extensionless react/jsx-runtime.
      jsx: 'react',
      inject: { React: ['react', '*'] },
      target,
      define,
    },
    output: {
      dir: 'dist',
      format: 'es',
      minify: true,
      sourcemap: true,
    },
  },
]);
