import type { Failure, Success } from '../../shared/result-types';

// Arguments are a JSON string, as the model's input schema requires
export type LlmMessageToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type LlmMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: LlmMessageToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string };

export type LlmTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type LlmInput = {
  messages: LlmMessage[];
  tools?: LlmTool[];
  maxTokens: number;
  // The JSON schema the final reply must match, sent as response_format when set
  responseSchema?: Record<string, unknown>;
};

export type LlmToolCall = {
  name: string;
  rawArgs: string;
};

// Neurons are what the Workers AI daily allowance is counted in
export type LlmUsage = {
  inputTokens: number;
  outputTokens: number;
  neurons?: number;
};

export type LlmOutput = {
  text: string;
  toolCalls: LlmToolCall[];
  // Missing when the response does not report it, so nothing may depend on it
  usage?: LlmUsage;
};

export type LlmErrorKind = 'quota' | 'capacity' | 'model';

export type LlmResult = Success<LlmOutput> | (Failure & { error: LlmErrorKind });

export interface LlmClient {
  run(input: LlmInput): Promise<LlmResult>;
}
