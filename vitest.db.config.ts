import { defineConfig } from 'vitest/config';

/**
 * Datenbank-/Backend-Tests gegen den LOKALEN Supabase-Stack (`npx supabase start`).
 * Aufruf: npm run test:db
 */
export default defineConfig({
  test: {
    include: ['tests/db/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
