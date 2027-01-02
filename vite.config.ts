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
      entry: ['index', 'viewer', 'viewer-figures', 'figures', 'static'].map((name) => resolve(import.meta.dirname, `src/${name}.ts`)),
      formats: ['es'],
      fileName: (_format, entry) => `${entry}.js`,
    },
    // The rules a text is read by come from chat-components and are built in: a server that only writes files installs no web components.
    rollupOptions: { external: [/^lit/, /^@iyulab\/(?!chat-components\/(?:utilities\/|fences$))/, 'marked', 'katex', 'mermaid', 'echarts'], output: { chunkFileNames: 'share-[hash].js' } },
  },
  plugins: [
    dts({
      include: ['src/**/*'],
      bundleTypes: { invokeOptions: { typescriptCompilerFolder: extractorTypescript } },
    }),
  ]
});
