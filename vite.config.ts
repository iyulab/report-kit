/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

// api-extractor brings its own TypeScript, but the plugin hands it the lib folder of the project's. When the project's is newer, the
// bundled analyzer cannot read the new lib files, so the folder of the one it really loads is named here.
const requireFromHere = createRequire(import.meta.url);
const extractorTypescript = dirname(
  requireFromHere.resolve('typescript/package.json', {
    paths: [dirname(requireFromHere.resolve('@microsoft/api-extractor/package.json'))],
  }),
);

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: (format, entry) => {
        return format === 'es' ? 'index.js' : `${entry}.${format}.js`;
      }
    },
  },
  plugins: [
    dts({
      include: ['src/**/*'],
      bundleTypes: { invokeOptions: { typescriptCompilerFolder: extractorTypescript } },
    }),
  ]
});
