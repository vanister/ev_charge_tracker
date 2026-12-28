import { styleText } from 'node:util';
import type { SessionResponse } from '../shared/assistant-tools';
import type { EvalCaseResult, EvalReport, EvalTrial, EvalTurn, EvalUsage } from './eval-types';

const MAX_REASONS = 5;
const MAX_MESSAGE_CHARS = 100;
const DETAIL_INDENT = '      ';
const LABEL_WIDTH = 11;

// Both off by default, so a caller such as an MCP server gets plain text
export type FormatOptions = { color?: boolean; verbose?: boolean };

export function formatReport(report: EvalReport, options: FormatOptions = {}): string {
  const paint = toPaint(options.color);
  const width = Math.max(...report.cases.map(({ id }) => id.length), 4);
  const { totals } = report;

  const lines = [
    paint(
      'dim',
      `Model ${report.model}  prompt v${report.promptVersion}  k=${report.k}  ${report.startedAt}`
    ),
    '',
    ...report.cases.flatMap((evalCase) => formatCase(evalCase, width, paint, !!options.verbose)),
    '',
    ...(report.stopped ? [paint('red', `Stopped early: ${report.stopped}`)] : []),
    `${totals.passed}/${totals.passed + totals.failed} passed  ` +
      `score ${formatScore(totals.score, paint)}  ${formatUsage(totals)}`
  ].join('\n');

  return lines;
}

type Paint = (format: Parameters<typeof styleText>[0], text: string) => string;

function formatCase(
  evalCase: EvalCaseResult,
  width: number,
  paint: Paint,
  verbose: boolean
): string[] {
  const row = [
    evalCase.passed ? paint('green', 'PASS') : paint('red', 'FAIL'),
    `${evalCase.trials.filter((trial) => trial.passed).length}/${evalCase.trials.length}`,
    formatScore(evalCase.score, paint),
    evalCase.id.padEnd(width),
    formatUsage(evalCase.usage)
  ].join('  ');

  const details = verbose && !evalCase.passed ? formatTranscript(evalCase, paint) : [];

  const lines: string[] = [
    row,
    ...topReasons(evalCase).map((reason) => `${DETAIL_INDENT}${reason}`),
    ...details.map((line) => `${DETAIL_INDENT}${line}`)
  ];

  return lines;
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

  const reasonLines = [...counted.values()]
    .sort((a, b) => a.score - b.score || b.count - a.count)
    .slice(0, MAX_REASONS)
    .map(({ text, count }) => `${text} (${count}/${evalCase.trials.length})`);

  return reasonLines;
}

// What the user said, then what the model sent back; identical responses across trials are shown
// once with their count, most common first
function formatTranscript(evalCase: EvalCaseResult, paint: Paint): string[] {
  const responses = evalCase.trials
    .map((trial) => formatResponse(trial))
    .reduce(
      (counts, text) => counts.set(text, (counts.get(text) ?? 0) + 1),
      new Map<string, number>()
    );

  const lines: string[] = [
    ...evalCase.conversation.map(
      (turn) => `${paint('cyan', turn.role.padEnd(LABEL_WIDTH))}${formatTurn(turn)}`
    ),
    ...[...responses]
      .sort(([, a], [, b]) => b - a)
      .map(([text, count]) => `${paint('yellow', `sent ×${count}`.padEnd(LABEL_WIDTH))}${text}`)
  ];

  return lines;
}

function formatTurn(turn: EvalTurn): string {
  const formatted = turn.role === 'assistant' ? formatReply(turn.reply) : shorten(turn.message);

  return formatted;
}

// An error shows what the model called, since that is usually why it is one.
// Reports saved before tool calls were kept have none
function formatResponse({ response, toolCalls = [] }: EvalTrial): string {
  if (response.type === 'final') {
    return formatReply(response.reply);
  }

  const calls = toolCalls.map(({ name, rawArgs }) => `${name} ${rawArgs}`);
  const formatted = [`error ${response.code}`, ...calls].join('  ');

  return formatted;
}

// A proposal's session is shown in full, since a wrong or extra field is usually why a case failed
function formatReply(reply: SessionResponse): string {
  if (reply.type === 'lookup') {
    return `lookup ${JSON.stringify(reply.findSessions)}`;
  }

  if (reply.type !== 'proposal') {
    return `${reply.type} ${shorten(reply.text)}`;
  }

  const { type, session } = reply.proposeSession;
  const proposal = `proposal ${type} ${JSON.stringify(session ?? {})}`;

  // The lead-in is shown too, since cleanReply fails a proposal on its text
  return reply.text ? `${proposal} ${shorten(reply.text)}` : proposal;
}

function shorten(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();

  return line.length > MAX_MESSAGE_CHARS ? `${line.slice(0, MAX_MESSAGE_CHARS - 1)}…` : line;
}

function formatScore(score: number, paint: Paint): string {
  if (score === 1) {
    return paint('green', score.toFixed(2));
  }

  if (score >= 0.8) {
    return paint('yellow', score.toFixed(2));
  }

  const formatted = paint('red', score.toFixed(2));

  return formatted;
}

function formatUsage(usage: EvalUsage): string {
  const formatted = [
    `in ${usage.inputTokens.toLocaleString('en-US')}`,
    `out ${usage.outputTokens.toLocaleString('en-US')}`,
    `${Math.round(usage.neurons).toLocaleString('en-US')} neurons`
  ].join('  ');

  return formatted;
}

// The caller decides on color, so styleText is told not to check the stream itself
function toPaint(color = false): Paint {
  return (format, text) => (color ? styleText(format, text, { validateStream: false }) : text);
}
