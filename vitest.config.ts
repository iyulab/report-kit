import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

const optimizeDeps = { include: ['katex', 'highlight.js/lib/common'] };
const browser = (name: 'chromium' | 'webkit', port: number) => ({
  optimizeDeps,
  test: {
    name: name === 'chromium' ? 'browser' : name,
    include: ['tests/browser/**/*.test.ts'],
    fileParallelism: false,
    browser: { enabled: true, provider: playwright(), instances: [{ browser: name, headless: true }] },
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
