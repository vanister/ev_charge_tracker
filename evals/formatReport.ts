import type { EvalCaseResult, EvalReport, EvalUsage } from './eval-types';

const MAX_REASONS = 5;

export function formatReport(report: EvalReport): string {
  const width = Math.max(...report.cases.map(({ id }) => id.length), 4);
  const { totals } = report;

  return [
    `Model ${report.model}  prompt v${report.promptVersion}  k=${report.k}  ${report.startedAt}`,
    '',
    ...report.cases.flatMap((evalCase) => formatCase(evalCase, width)),
    '',
    ...(report.stopped ? [`Stopped early: ${report.stopped}`] : []),
    `${totals.passed}/${totals.passed + totals.failed} passed  score ${totals.score.toFixed(2)}` +
      `  ${formatUsage(totals)}`
  ].join('\n');
}

function formatCase(evalCase: EvalCaseResult, width: number): string[] {
  const row = [
    evalCase.passed ? 'PASS' : 'FAIL',
    `${evalCase.trials.filter((trial) => trial.passed).length}/${evalCase.trials.length}`,
    evalCase.score.toFixed(2),
    evalCase.id.padEnd(width),
    formatUsage(evalCase.usage)
  ].join('  ');

  return [row, ...topReasons(evalCase).map((reason) => `      ${reason}`)];
}

// The same reason across trials is shown once with its count, worst first
function topReasons(evalCase: EvalCaseResult): string[] {
  const reasons = evalCase.trials
    .flatMap((trial) => trial.scores)
    .filter((score) => !!score.reason)
    .map((score) => ({ text: `${score.evaluator}: ${score.reason}`, score: score.score }));

  const counted = reasons.reduce(
    (byText, reason) =>
      byText.set(reason.text, { ...reason, count: (byText.get(reason.text)?.count ?? 0) + 1 }),
    new Map<string, (typeof reasons)[number] & { count: number }>()
  );

  return [...counted.values()]
    .sort((a, b) => a.score - b.score || b.count - a.count)
    .slice(0, MAX_REASONS)
    .map(({ text, count }) => `${text} (${count}/${evalCase.trials.length})`);
}

function formatUsage(usage: EvalUsage): string {
  return [
    `in ${usage.inputTokens.toLocaleString('en-US')}`,
    `out ${usage.outputTokens.toLocaleString('en-US')}`,
    `${Math.round(usage.neurons).toLocaleString('en-US')} neurons`
  ].join('  ');
}
