// First, so no date is formatted before the zone is pinned, whatever the other imports do
import './evalTimeZone';
import type { EvalOptions } from './eval-types';
import { loadEvalEnv, readFormatOptions } from './evalCli';
import { runSuite } from './evalRunner';
import { DEFAULT_K, MAX_NEURONS, SUITES } from './suites';

loadEvalEnv();

const suites = readList(process.env.EVAL_SUITES);
const unknown = suites.filter((name) => !Object.hasOwn(SUITES, name));

if (unknown.length) {
  console.error(`Unknown suite: ${unknown.join(', ')}. Suites: ${Object.keys(SUITES).join(', ')}`);
  process.exit(1);
}

const options = readOptions(process.env);
const format = readFormatOptions(process.env, !!process.stdout.isTTY);

// One suite at a time, so their spending and output never interleave
for (const suite of suites.length ? suites : Object.keys(SUITES)) {
  const cases = SUITES[suite];
  const result = await runSuite(suite, cases, options, format);

  if (!result.success) {
    console.error(`${suite} failed: ${result.error}`);
    process.exitCode = 1;
  }
}

function readOptions(env: NodeJS.ProcessEnv): EvalOptions {
  const options: EvalOptions = {
    k: env.EVAL_K ? +env.EVAL_K : DEFAULT_K,
    cases: readList(env.EVAL_CASES),
    maxNeurons: MAX_NEURONS,
    force: env.EVAL_FORCE === '1'
  };

  return options;
}

function readList(value = ''): string[] {
  const list = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => !!item);

  return list;
}
