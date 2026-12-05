// First, so no date is formatted before the zone is pinned, whatever the other imports do
import './evalTimeZone';
import { existsSync } from 'node:fs';
import type { EvalOptions } from './eval-types';
import { runSuite } from './evalRunner';
import { DEFAULT_K, MAX_NEURONS, SUITES } from './suites';

const ENV_FILE = `${import.meta.dirname}/.env`;

// The only place env is read, so the core and the suites stay usable from an MCP server.
// A variable set in the shell wins over the file
if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const names = readList(process.env.EVAL_SUITES);
const unknown = names.filter((name) => !Object.hasOwn(SUITES, name));

if (unknown.length) {
  console.error(`Unknown suite: ${unknown.join(', ')}. Suites: ${Object.keys(SUITES).join(', ')}`);
  process.exit(1);
}

const options = readOptions(process.env);

// One suite at a time, so their spending and output never interleave
for (const name of names.length ? names : Object.keys(SUITES)) {
  const result = await runSuite(name, SUITES[name], options);

  if (!result.success) {
    console.error(`${name} failed: ${result.error}`);
    process.exitCode = 1;
  }
}

function readOptions(env: NodeJS.ProcessEnv): EvalOptions {
  return {
    k: env.EVAL_K ? +env.EVAL_K : DEFAULT_K,
    cases: readList(env.EVAL_CASES),
    maxNeurons: MAX_NEURONS,
    force: env.EVAL_FORCE === '1'
  };
}

function readList(value = ''): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => !!item);
}
