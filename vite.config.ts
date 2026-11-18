import { defineConfig } from 'vitest/config';
import solid from 'vite-plugin-solid';
import { existsSync, readFileSync } from 'node:fs';

import { prefillFrom } from './scripts/prefill';

const prefill = () => prefillFrom(process.env, () => (existsSync('config.local.json') ? readFileSync('config.local.json', 'utf8') : null));

// webOS loads the app from file://, where Chromium 79 refuses module scripts.
// Emit one classic IIFE bundle and strip type="module"/crossorigin from the HTML.
const classicScript = {
  name: 'classic-script',
  enforce: 'post' as const,
  transformIndexHtml(html: string) {
    return html.replace(/<script type="module" crossorigin/g, '<script defer').replace(/ crossorigin/g, '');
  },
};

export default defineConfig({
  base: './',
  plugins: [solid(), classicScript],
  publicDir: 'webos',
  define: process.env.VITEST ? {} : { __PREFILL__: JSON.stringify(prefill()) },
  build: { target: 'chrome79', outDir: 'dist', modulePreload: false, cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
  worker: { format: 'iife' },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/' } },
    globals: true,
    setupFiles: ['vitest.setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
  resolve: { conditions: ['development', 'browser'] },
});
