import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    setupFiles: ['./test/setupLocale.ts'],
    pool: 'threads',
    environment: 'node',
    // The git tests spawn real git processes against temp repos.
    testTimeout: 30_000
  }
})
