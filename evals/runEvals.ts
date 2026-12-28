import type { ErrorCode, SessionResponse } from '../shared/assistant-tools';
import type { AssistantRequest, AssistantResponse, Lookup, Turn } from '../shared/assistant-types';
import type { Result } from '../shared/result-types';
import { failure, success } from '../shared/resultUtils';
import { AGENTS } from '../worker/assistant/agentRegistry';
import { createErrorResponse } from '../worker/assistant/assistantResponses';
import type { AssistantConfig } from '../worker/assistant/assistantConfig';
import { buildPrompt } from '../worker/assistant/buildPrompt';
import type { LlmUsage } from '../worker/assistant/llm-types';
import { toLlmTools } from '../worker/assistant/llmClient';
import type { AssistantDeps, AssistantRunResult } from '../worker/assistant/run-assistant-types';
import { runAssistant } from '../worker/assistant/runAssistant';
import type {
  EvalCase,
  EvalCaseResult,
  EvalEstimate,
  EvalOptions,
  EvalReport,
  EvalTrial,
  EvalTurn,
  EvalUsage
} from './eval-types';

// A case passes when this share of its trials are fully right
const PASS_RATE = 0.8;
// A rough average for English and JSON, which is close enough for a budget guard
const CHARS_PER_TOKEN = 4;
// Gemma 4 26B prices in neurons per million tokens; update them if ASSISTANT_MODEL changes
const NEURONS_PER_INPUT_TOKEN = 9_091 / 1_000_000;
const NEURONS_PER_OUTPUT_TOKEN = 27_273 / 1_000_000;
const NO_USAGE: EvalUsage = { inputTokens: 0, outputTokens: 0, neurons: 0 };

type ReportHeader = Pick<EvalReport, 'model' | 'promptVersion' | 'k' | 'startedAt'>;

export async function runEvals(
  cases: EvalCase[],
  deps: AssistantDeps,
  options: EvalOptions
): Promise<Result<EvalReport>> {
  const selected = selectCases(cases, options.cases);

  if (!selected.length) {
    return failure(`No cases match: ${options.cases?.join(', ') || 'no cases given'}`);
  }

  // Options may come from user input, such as an MCP tool call
  if (!Number.isInteger(options.k) || options.k < 1) {
    return failure(`k must be a whole number of at least 1, got ${options.k}`);
  }

  const estimate = estimateRun(selected, deps.config, options.k);

  options.onEstimate?.(estimate);

  // Written as not-within so a NaN cap refuses instead of passing
  if (!(estimate.neurons <= options.maxNeurons) && !options.force) {
    return failure(
      `The estimate of ${estimate.neurons} neurons is over the ${options.maxNeurons} cap; ` +
        'force the run to go over it'
    );
  }

  const header: ReportHeader = {
    model: deps.config.model,
    // Every case in a suite is in the same area
    promptVersion: AGENTS[selected[0].request.area].prompt.version,
    k: options.k,
    startedAt: new Date().toISOString()
  };
  const results: EvalCaseResult[] = [];

  // One case at a time, so the daily allowance running out stops the cases after it
  for (const evalCase of selected) {
    const trials = await runTrials(evalCase, deps, options.k);

    // The case is left out since its scores are cut short, but what it spent still counts
    if (trials.some(({ response }) => isError(response, 'quota_exhausted'))) {
      return success(toReport(header, results, sumTrialUsage(trials), 'quota_exhausted'));
    }

    results.push(toCaseResult(evalCase, trials));
    options.onProgress?.({
      caseId: evalCase.id,
      completed: results.length,
      total: selected.length
    });
  }

  const result = success(toReport(header, results, NO_USAGE));

  return result;
}

// Worst case: every trial writes maxOutputTokens. Retries are not counted
function estimateRun(cases: EvalCase[], config: AssistantConfig, k: number): EvalEstimate {
  const neuronsPerCase = cases.map(
    (evalCase) => k * toNeurons(estimateInputTokens(evalCase), config.maxOutputTokens)
  );
  const estimate: EvalEstimate = {
    caseIds: cases.map(({ id }) => id),
    calls: cases.length * k,
    neurons: Math.ceil(sum(neuronsPerCase))
  };

  return estimate;
}

function selectCases(cases: EvalCase[], filters: string[] = []): EvalCase[] {
  if (!filters.length) {
    return cases;
  }

  const selected = cases.filter(({ id }) => filters.some((filter) => id.includes(filter)));

  return selected;
}

// The same messages and tools the model receives, measured in characters
function estimateInputTokens({ request }: EvalCase): number {
  const agent = AGENTS[request.area];
  const tools = toLlmTools(agent.tools);
  const chars = [buildPrompt(request), tools]
    .map((part) => JSON.stringify(part).length)
    .reduce((total, length) => total + length, 0);

  return chars / CHARS_PER_TOKEN;
}

function runTrials(evalCase: EvalCase, deps: AssistantDeps, k: number): Promise<EvalTrial[]> {
  // todo - keep an eye on these parallel runs since workers ai might have limits we might hit
  const trials = Promise.all(
    Array.from({ length: k }, () => runTrial(evalCase, deps).catch(toFailedTrial))
  );

  return trials;
}

async function runTrial(evalCase: EvalCase, deps: AssistantDeps): Promise<EvalTrial> {
  const run = await runWithRetry(evalCase, deps);
  // An evaluator with nothing to judge returns no result, so it is left out of the trial's mean
  const scores = evalCase.evaluators.flatMap((evaluator) => {
    const result = evaluator.evaluate(run);

    const scores = result ? [{ evaluator: evaluator.name, ...result }] : [];

    return scores;
  });

  const trial: EvalTrial = {
    response: run.response,
    toolCalls: run.toolCalls,
    usage: run.usage,
    score: mean(scores.map(({ score }) => score)),
    // Partial credit is for trends; one wrong field is still a wrong card to the user
    passed: scores.every(({ score }) => score === 1),
    scores
  };

  return trial;
}

// A throw is a bug in a client or an evaluator; scoring it keeps the finished cases and the Result
function toFailedTrial(error: unknown): EvalTrial {
  const reason = error instanceof Error ? error.message : `${error}`;

  const failedTrial: EvalTrial = {
    response: createErrorResponse('model_error'),
    toolCalls: [],
    score: 0,
    passed: false,
    scores: [{ evaluator: 'runTrial', score: 0, reason: `threw ${reason}` }]
  };

  return failedTrial;
}

// A busy model is a capacity blip rather than the prompt's fault, so it gets one more try
async function runWithRetry(
  { request }: EvalCase,
  deps: AssistantDeps
): Promise<AssistantRunResult> {
  const run = await runAssistant(request, deps);

  // todo - consider adding a backoff delay
  const finalRun = isError(run.response, 'unavailable') ? runAssistant(request, deps) : run;

  return finalRun;
}

function toCaseResult({ id, request }: EvalCase, trials: EvalTrial[]): EvalCaseResult {
  const passedTrials = trials.filter((trial) => trial.passed).length;

  const caseResult: EvalCaseResult = {
    id,
    score: mean(trials.map((trial) => trial.score)),
    passed: passedTrials / trials.length >= PASS_RATE,
    usage: sumTrialUsage(trials),
    conversation: toConversation(request),
    trials
  };

  return caseResult;
}

function toConversation(request: AssistantRequest): EvalTurn[] {
  const conversation: EvalTurn[] = [
    ...request.history.map(toEvalTurn),
    { role: 'user', message: request.message },
    ...(request.lookup
      ? [toEvalTurn({ role: 'assistant', reply: toLookupReply(request.lookup) })]
      : [])
  ];

  return conversation;
}

function toLookupReply({ findSessions }: Lookup): SessionResponse {
  const lookupReply: SessionResponse = { type: 'lookup', findSessions };

  return lookupReply;
}

function toEvalTurn(turn: Turn): EvalTurn {
  const evalTurn: EvalTurn =
    turn.role === 'assistant'
      ? { role: 'assistant', reply: turn.reply }
      : { role: 'user', message: turn.text };

  return evalTurn;
}

function toReport(
  header: ReportHeader,
  cases: EvalCaseResult[],
  unscoredUsage: EvalUsage,
  stopped?: EvalReport['stopped']
): EvalReport {
  const passed = cases.filter((evalCase) => evalCase.passed).length;

  const report: EvalReport = {
    ...header,
    stopped,
    cases,
    totals: {
      score: mean(cases.map(({ score }) => score)),
      passed,
      failed: cases.length - passed,
      ...sumUsage([...cases.map(({ usage }) => usage), unscoredUsage])
    }
  };

  return report;
}

// Workers AI does not always report neurons, so they are worked out from the tokens instead
function toEvalUsage(usage?: LlmUsage): EvalUsage {
  if (!usage) {
    return NO_USAGE;
  }

  const evalUsage: EvalUsage = {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    neurons: usage.neurons ?? toNeurons(usage.inputTokens, usage.outputTokens)
  };

  return evalUsage;
}

function sumTrialUsage(trials: EvalTrial[]): EvalUsage {
  const trialUsage = sumUsage(trials.map((trial) => toEvalUsage(trial.usage)));

  return trialUsage;
}

function sumUsage(usages: EvalUsage[]): EvalUsage {
  const total = usages.reduce(
    (total, usage) => ({
      inputTokens: total.inputTokens + usage.inputTokens,
      outputTokens: total.outputTokens + usage.outputTokens,
      neurons: total.neurons + usage.neurons
    }),
    NO_USAGE
  );

  return total;
}

function toNeurons(inputTokens: number, outputTokens: number): number {
  return inputTokens * NEURONS_PER_INPUT_TOKEN + outputTokens * NEURONS_PER_OUTPUT_TOKEN;
}

function isError(response: AssistantResponse, code: ErrorCode): boolean {
  return response.type === 'error' && response.code === code;
}

// Rounded so stored and printed scores read 0.8, not 0.7999999999999999
function mean(values: number[]): number {
  return values.length ? Math.round((sum(values) / values.length) * 1000) / 1000 : 0;
}

function sum(values: number[]): number {
  const total = values.reduce((total, value) => total + value, 0);

  return total;
}
