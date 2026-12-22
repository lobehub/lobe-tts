import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

import { name } from './package.json';

export default defineConfig({
  test: {
    // Absolute: a relative './src' resolves against each importer, so nested `@/…` imports failed.
    alias: {
      '@': fileURLToPath(new URL('src', import.meta.url)),
      [name]: fileURLToPath(new URL('src', import.meta.url)),
    },
    environment: 'jsdom',
    globals: true,
  },
});
