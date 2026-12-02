import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Evals call the real model and spend the daily neuron allowance, so they run by hand only and
// never as part of `npm test`
export default defineConfig(({ mode }) => ({
  test: {
    environment: 'node',
    include: ['evals/**/*.eval.ts'],
    // A run makes many sequential model calls
    testTimeout: 300_000,
    // Lets the report print as plain text instead of under Vitest's per-test log headers
    disableConsoleIntercept: true,
    env: {
      // Expected dates in the cases are local to this zone
      TZ: 'America/Los_Angeles',
      // Options from evals/.env; a variable set in the shell wins over the file
      ...loadEnv(mode, 'evals', 'EVAL_')
    }
  }
}));
