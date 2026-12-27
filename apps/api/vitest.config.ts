import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      DATABASE_PATH: ':memory:',
      JWT_SECRET: 'test-secret-not-for-production',
    },
    server: {
      deps: {
        // node:sqlite is a Node built-in; keep Vite from trying to bundle it.
        external: [/^node:/],
      },
    },
  },
});
