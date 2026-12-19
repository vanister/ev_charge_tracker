import { z } from 'zod';
import type { ToolDefinition } from '../../shared/assistant-tools';
import { failure, success } from '../../shared/resultUtils';
import type {
  LlmClient,
  LlmErrorKind,
  LlmInput,
  LlmOutput,
  LlmResult,
  LlmTool,
  LlmToolCall,
  LlmUsage
} from './llm-types';
import { workersAiResponseSchema, type RawToolCall, type RawUsage } from './llmSchema';

// Codes from the Workers AI errors page
export const QUOTA_ERROR_CODES = ['3036'];
export const CAPACITY_ERROR_CODES = ['3040'];

export function createWorkersAiClient(ai: Ai, modelName: string): LlmClient {
  return {
    run: (input) => runWithWorkersAi(ai, modelName, input)
  };
}

export function toLlmTools(tools: ToolDefinition[]): LlmTool[] {
  return tools.map((tool) => {
    // The model's tool format has no use for the schema dialect marker
    const { $schema: _dialect, ...parameters } = z.toJSONSchema(tool.argsSchema);

    return { name: tool.name, description: tool.description, parameters };
  });
}

export function parseWorkersAiResponse(raw: unknown): LlmOutput | undefined {
  const parsed = workersAiResponseSchema.safeParse(raw);

  if (!parsed.success) {
    return undefined;
  }

  const message = parsed.data.choices?.[0]?.message;
  const calls = parsed.data.tool_calls ?? message?.tool_calls ?? [];

  return {
    text: parsed.data.response ?? message?.content ?? '',
    toolCalls: calls.map(toLlmToolCall).filter((call) => !!call.name),
    usage: toLlmUsage(parsed.data.usage)
  };
}

export function classifyAiError(error: unknown): LlmErrorKind {
  const text = error instanceof Error ? error.message : `${error}`;

  if (hasErrorCode(text, QUOTA_ERROR_CODES)) {
    return 'quota';
  }

  if (hasErrorCode(text, CAPACITY_ERROR_CODES)) {
    return 'capacity';
  }

  return 'model';
}

async function runWithWorkersAi(ai: Ai, modelName: string, input: LlmInput): Promise<LlmResult> {
  try {
    const raw = await runModel(ai, modelName, input);
    const output = parseWorkersAiResponse(raw);

    return output ? success(output) : { ...failure('model'), error: 'model' };
  } catch (error) {
    return { ...failure('model'), error: classifyAiError(error) };
  }
}

// The binding's types do not list this model, so the untyped call is isolated here
function runModel(ai: Ai, modelName: string, input: LlmInput): Promise<unknown> {
  const run = ai.run.bind(ai) as unknown as (model: string, inputs: unknown) => Promise<unknown>;

  return run(modelName, {
    messages: input.messages,
    tools: input.tools,
    max_tokens: input.maxTokens,
    // Thinking tokens cost neurons and add delay
    chat_template_kwargs: { enable_thinking: false }
  });
}

function toLlmToolCall(call: RawToolCall): LlmToolCall {
  const args = call.function?.arguments ?? call.arguments;

  return {
    name: call.function?.name ?? call.name ?? '',
    // Arguments arrive as JSON text or as an already parsed object depending on the model
    rawArgs: typeof args === 'string' ? args : JSON.stringify(args ?? {})
  };
}

function toLlmUsage(usage: RawUsage): LlmUsage | undefined {
  if (!usage) {
    return undefined;
  }

  return {
    inputTokens: usage.prompt_tokens,
    outputTokens: usage.completion_tokens,
    neurons: usage.neurons
  };
}

function hasErrorCode(text: string, codes: string[]): boolean {
  return codes.some((code) => new RegExp(`\\b${code}\\b`).test(text));
}
