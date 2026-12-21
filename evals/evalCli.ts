import { existsSync } from 'node:fs';
import type { FormatOptions } from './formatReport';

// From this file, not the working directory, so a wrapper started elsewhere uses the same files
export const RESULTS_DIR = `${import.meta.dirname}/results`;

const ENV_FILE = `${import.meta.dirname}/.env`;

// Only the command-line entry points read env, so the core and the suites stay usable from an MCP
// server. A variable set in the shell wins over the file
export function loadEvalEnv(): void {
  if (existsSync(ENV_FILE)) {
    process.loadEnvFile(ENV_FILE);
  }
}

// Color only on a terminal, so a piped or saved report has no escape codes. FORCE_COLOR is left
// out on purpose, since nothing reads these reports through a pager yet
export function readFormatOptions(env: NodeJS.ProcessEnv, isTerminal: boolean): FormatOptions {
  const formatOptions: FormatOptions = {
    color: isTerminal && !env.NO_COLOR,
    verbose: env.EVAL_VERBOSE === '1'
  };

  return formatOptions;
}
