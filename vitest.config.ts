import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

const optimizeDeps = {
  include: ['katex', 'highlight.js/lib/common', 'mermaid', '@iyulab/u-widgets', '@iyulab/u-widgets/charts', '@iyulab/u-scene', '@iyulab/u-scene/engineering'],
  // Bundled, its WebAssembly is not found.
  exclude: ['@iyulab/declart-web'],
};
const browser = (name: 'chromium' | 'webkit', port: number) => ({
  optimizeDeps,
  test: {
    name: name === 'chromium' ? 'browser' : name,
    include: ['tests/browser/**/*.test.ts'],
    fileParallelism: false,
    // With real scrollbars: headless ones have no width, and what a scrollbar takes from the page would not show.
    browser: { enabled: true, provider: playwright({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } }), instances: [{ browser: name, headless: true }] },
    api: { host: '127.0.0.1', port },
  },
});

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/*.test.ts'], environment: 'node' } },
      browser('chromium', 41521),
      browser('webkit', 41522),
    ],
  },
});
