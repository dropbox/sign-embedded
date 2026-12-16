import { defineConfig } from 'rolldown';
import { dts } from 'rolldown-plugin-dts';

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
    input: 'src/react/index.ts',
    external: ['react'],
    checks: { moduleLevelDirective: false },
    plugins: [
      {
        name: 'react-core-entry',
        resolveId(source, importer) {
          if (source === '../index' && /[\\/]src[\\/]react[\\/]/.test(importer ?? '')) {
            return { id: './sign-embedded.js', external: true };
          }
        },
      },
    ],
    output: {
      file: 'dist/react.js',
      format: 'es',
      minify: true,
      sourcemap: true,
    },
  },
]);
