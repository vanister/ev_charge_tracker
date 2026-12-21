import { mkdir, writeFile } from 'node:fs/promises';
import type { Result } from '../shared/result-types';
import { failure, success } from '../shared/resultUtils';
import type { EvalCase, EvalOptions, EvalReport } from './eval-types';
import { RESULTS_DIR } from './evalCli';
import { createEvalDeps, type EvalDeps } from './evalDeps';
import { formatReport, type FormatOptions } from './formatReport';
import { runEvals } from './runEvals';

// The console side of a suite. Low scores are findings in the report, not failures; only a run
// that could not finish fails
export async function runSuite(
  suite: string,
  cases: EvalCase[],
  options: EvalOptions,
  format: FormatOptions
): Promise<Result<EvalReport>> {
  try {
    // A throw, such as no `wrangler login` or an unwritable results dir, still becomes a Result
    const deps = await createEvalDeps();

    const suiteResult = await runWithDeps(suite, cases, options, format, deps);

    return suiteResult;
  } catch (error) {
    const suiteResult = failure(toMessage(error));

    return suiteResult;
  }
}

async function runWithDeps(
  suite: string,
  cases: EvalCase[],
  options: EvalOptions,
  format: FormatOptions,
  deps: EvalDeps
): Promise<Result<EvalReport>> {
  try {
    const result = await runEvals(cases, deps, {
      ...options,
      onEstimate: (estimate) =>
        console.log(
          `\n${suite}: ${estimate.caseIds.join(', ')}\n` +
            `${estimate.calls} calls, about ${estimate.neurons} neurons at most ` +
            `(cap ${options.maxNeurons})\n`
        ),
      onProgress: ({ caseId, completed, total }) => console.log(`  ${completed}/${total} ${caseId}`)
    });

    if (!result.success) {
      return result;
    }

    const path = await writeReport(suite, result.data);

    console.log(`\n${formatReport(result.data, format)}\n\nSaved ${path}\n`);

    const suiteResult = result.data.stopped
      ? failure(`The run stopped early: ${result.data.stopped}`)
      : success(result.data);

    return suiteResult;
  } finally {
    // Closing can fail after the run is done, as under Zed's debugger ("Server is not running").
    // The run's result stands, so the failure is only reported
    await deps.dispose().catch((error: unknown) => {
      console.warn(`Could not close the Wrangler proxy: ${toMessage(error)}`);
    });
  }
}

// The time to the second is in the name, so runs started in the same minute are all kept
async function writeReport(suite: string, report: EvalReport): Promise<string> {
  const stamp = report.startedAt.slice(0, 19).replaceAll(':', '');
  const model = report.model.split('/').at(-1);
  const path = `${RESULTS_DIR}/${stamp}-${suite}-p${report.promptVersion}-${model}.json`;

  await mkdir(RESULTS_DIR, { recursive: true });
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);

  return path;
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : `${error}`;
}
