import { mkdir, writeFile } from 'node:fs/promises';
import type { Result } from '../shared/result-types';
import { failure, success } from '../shared/resultUtils';
import type { EvalCase, EvalOptions, EvalReport } from './eval-types';
import { createEvalDeps, type EvalDeps } from './evalDeps';
import { formatReport } from './formatReport';
import { estimateRun, runEvals } from './runEvals';

// From this file, not the working directory, so a wrapper started elsewhere writes here too
const RESULTS_DIR = `${import.meta.dirname}/results`;

// The console side of a suite. Low scores are findings in the report, not failures; only a run
// that could not finish fails
export async function runSuite(
  suite: string,
  cases: EvalCase[],
  options: EvalOptions
): Promise<Result<EvalReport>> {
  try {
    // A throw, such as no `wrangler login` or an unwritable results folder, keeps the Result contract
    const deps = await createEvalDeps();

    return await runWithDeps(suite, cases, options, deps);
  } catch (error) {
    return failure(toMessage(error));
  }
}

async function runWithDeps(
  suite: string,
  cases: EvalCase[],
  options: EvalOptions,
  deps: EvalDeps
): Promise<Result<EvalReport>> {
  try {
    const estimate = estimateRun(cases, deps.config, options);

    console.log(
      `\n${suite}: ${estimate.caseIds.join(', ')}\n` +
        `${estimate.calls} calls, about ${estimate.neurons} neurons at most ` +
        `(cap ${options.maxNeurons})\n`
    );

    const result = await runEvals(cases, deps, {
      ...options,
      onProgress: ({ caseId, completed, total }) => console.log(`  ${completed}/${total} ${caseId}`)
    });

    if (!result.success) {
      return result;
    }

    const path = await writeReport(suite, result.data);

    console.log(`\n${formatReport(result.data)}\n\nSaved ${path}\n`);

    return result.data.stopped
      ? failure(`The run stopped early: ${result.data.stopped}`)
      : success(result.data);
  } finally {
    // Closing can fail after the run is done, as under Zed's debugger ("Server is not running").
    // The run's result stands, so the failure is only reported
    await deps.dispose().catch((error: unknown) => {
      console.warn(`Could not close the Wrangler proxy: ${toMessage(error)}`);
    });
  }
}

// The time is in the name so several runs on one day are all kept
async function writeReport(suite: string, report: EvalReport): Promise<string> {
  const stamp = report.startedAt.slice(0, 16).replace(':', '');
  const model = report.model.split('/').at(-1);
  const path = `${RESULTS_DIR}/${stamp}-${suite}-p${report.promptVersion}-${model}.json`;

  await mkdir(RESULTS_DIR, { recursive: true });
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);

  return path;
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : `${error}`;
}
