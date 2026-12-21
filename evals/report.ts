import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Result } from '../shared/result-types';
import { failure, success } from '../shared/resultUtils';
import type { EvalReport } from './eval-types';
import { loadEvalEnv, readFormatOptions, RESULTS_DIR } from './evalCli';
import { formatReport } from './formatReport';

// Prints a saved report again, without calling Wrangler or the model
loadEvalEnv();

// npm runs scripts from the repo root, so a relative path is resolved from where npm was run
const result = await printReport(
  process.argv[2] && resolve(process.env.INIT_CWD ?? process.cwd(), process.argv[2])
);

if (!result.success) {
  console.error(result.error);
  process.exit(1);
}

console.log(result.data);

// Formatting is inside the Result too, so a file that only looks like a report still fails with a
// one-line message instead of a stack trace
async function printReport(path?: string): Promise<Result<string>> {
  try {
    const file = path ?? (await findLatest());

    if (!file) {
      return failure(`No reports in ${RESULTS_DIR}; run npm run eval first`);
    }

    const report: EvalReport = JSON.parse(await readFile(file, 'utf8'));

    // Any JSON parses, so a file that isn't a report fails here instead of in formatReport
    if (!Array.isArray(report?.cases) || !report.totals) {
      return failure(`${file} is not an eval report`);
    }

    const format = readFormatOptions(process.env, !!process.stdout.isTTY);

    const result = success(`${file}\n\n${formatReport(withConversations(report), format)}\n`);

    return result;
  } catch (error) {
    const result = failure(
      `Could not read the report: ${error instanceof Error ? error.message : error}`
    );

    return result;
  }
}

// Reports saved before the conversation was kept have none
function withConversations(report: EvalReport): EvalReport {
  const reportWithConversations: EvalReport = {
    ...report,
    cases: report.cases.map((evalCase) => ({
      ...evalCase,
      conversation: evalCase.conversation ?? []
    }))
  };

  return reportWithConversations;
}

// Report names start with their UTC start time, so the last one by name is the newest
async function findLatest(): Promise<string | undefined> {
  if (!existsSync(RESULTS_DIR)) {
    return undefined;
  }

  const names = (await readdir(RESULTS_DIR)).filter((name) => name.endsWith('.json')).sort();

  return names.length ? `${RESULTS_DIR}/${names.at(-1)}` : undefined;
}
