import type { AssistantRequest, AssistantResponse } from '../shared/assistant-types';
import type { LlmUsage } from '../worker/assistant/llm-types';
import type { AssistantRun } from '../worker/assistant/run-assistant-types';

// Reason explains anything below 1, so a report shows why a trial lost points
export type EvalScore = { score: number; reason?: string };

export interface Evaluator {
  name: string;
  // undefined when there is nothing to judge, such as no text on a tool call, so the trial leaves it out
  evaluate(run: AssistantRun): EvalScore | undefined;
}

export type EvalCase = {
  id: string;
  description: string;
  request: AssistantRequest;
  evaluators: Evaluator[];
};

export type EvalProgress = { caseId: string; completed: number; total: number };

export type EvalOptions = {
  k: number;
  // Each entry matches any case id that contains it; empty or missing runs every case
  cases?: string[];
  maxNeurons: number;
  force: boolean;
  // The core never prints, so entry points report progress their own way, such as an MCP
  // progress notification
  onProgress?: (progress: EvalProgress) => void;
};

export type EvalEstimate = { caseIds: string[]; calls: number; neurons: number };

export type EvalUsage = { inputTokens: number; outputTokens: number; neurons: number };

export type EvalTrial = {
  response: AssistantResponse;
  // Missing when Workers AI did not report it, such as on an error
  usage?: LlmUsage;
  score: number;
  // Every evaluator scored 1
  passed: boolean;
  scores: (EvalScore & { evaluator: string })[];
};

export type EvalTurn =
  | { role: 'user' | 'assistant'; message: string }
  | { role: 'tool'; name: string; args: Record<string, unknown> };

export type EvalCaseResult = {
  id: string;
  score: number;
  passed: boolean;
  usage: EvalUsage;
  // The back and forth, with tool calls as a name and args, ending with this case's message. Tool
  // results, the system prompt and the context are left out
  conversation: EvalTurn[];
  trials: EvalTrial[];
};

export type EvalReport = {
  model: string;
  promptVersion: number;
  k: number;
  startedAt: string;
  // Set when the daily allowance ran out, so a partial report is not read as a full one
  stopped?: 'quota_exhausted';
  cases: EvalCaseResult[];
  totals: EvalUsage & { score: number; passed: number; failed: number };
};
