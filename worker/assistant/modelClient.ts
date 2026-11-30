import { z } from 'zod';
import type { ToolDefinition } from '../../shared/assistant-tools';
import type { Failure, Success } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

// Arguments are a JSON string, as the model's input schema requires
export type ModelMessageToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type ModelMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: ModelMessageToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string };

export type ModelTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type ModelInput = {
  messages: ModelMessage[];
  tools: ModelTool[];
  maxTokens: number;
};

export type ModelToolCall = {
  name: string;
  rawArgs: string;
};

export type ModelOutput = {
  text: string;
  toolCalls: ModelToolCall[];
};

export type ModelErrorKind = 'quota' | 'capacity' | 'model';

export type ModelResult = Success<ModelOutput> | (Failure & { error: ModelErrorKind });

export interface ModelClient {
  complete(input: ModelInput): Promise<ModelResult>;
}

// Codes from the Workers AI errors page
export const QUOTA_ERROR_CODES = ['3036'];
export const CAPACITY_ERROR_CODES = ['3040'];

const toolArgumentsSchema = z.union([z.string(), z.record(z.string(), z.unknown())]).nullish();

const rawToolCallSchema = z.object({
  name: z.string().optional(),
  arguments: toolArgumentsSchema,
  function: z.object({ name: z.string(), arguments: toolArgumentsSchema }).optional()
});

// The documented Workers AI shape is { response, tool_calls }; the OpenAI-style choices shape is tolerated too
const responseSchema = z.object({
  response: z.string().nullish(),
  tool_calls: z.array(rawToolCallSchema).nullish(),
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z.array(rawToolCallSchema).nullish()
        })
      })
    )
    .nullish()
});

export function createWorkersAiClient(ai: Ai, modelName: string): ModelClient {
  return { complete: (input) => completeWithWorkersAi(ai, modelName, input) };
}

export function toModelTools(tools: ToolDefinition[]): ModelTool[] {
  return tools.map((tool) => {
    // The model's tool format has no use for the schema dialect marker
    const { $schema: _dialect, ...parameters } = z.toJSONSchema(tool.argsSchema);

    return { name: tool.name, description: tool.description, parameters };
  });
}

export function parseWorkersAiResponse(raw: unknown): ModelOutput | undefined {
  const parsed = responseSchema.safeParse(raw);

  if (!parsed.success) {
    return undefined;
  }

  const message = parsed.data.choices?.[0]?.message;
  const calls = parsed.data.tool_calls ?? message?.tool_calls ?? [];

  return {
    text: parsed.data.response ?? message?.content ?? '',
    toolCalls: calls.map(toModelToolCall).filter((call) => !!call.name)
  };
}

export function classifyAiError(error: unknown): ModelErrorKind {
  const text = error instanceof Error ? error.message : `${error}`;

  if (hasErrorCode(text, QUOTA_ERROR_CODES)) {
    return 'quota';
  }

  if (hasErrorCode(text, CAPACITY_ERROR_CODES)) {
    return 'capacity';
  }

  return 'model';
}

async function completeWithWorkersAi(
  ai: Ai,
  modelName: string,
  input: ModelInput
): Promise<ModelResult> {
  try {
    const raw = await runModel(ai, modelName, input);
    const output = parseWorkersAiResponse(raw);

    return output ? success(output) : { ...failure('model'), error: 'model' };
  } catch (error) {
    return { ...failure('model'), error: classifyAiError(error) };
  }
}

// The binding's types do not list this model, so the untyped call is isolated here
function runModel(ai: Ai, modelName: string, input: ModelInput): Promise<unknown> {
  const run = ai.run.bind(ai) as unknown as (model: string, inputs: unknown) => Promise<unknown>;

  return run(modelName, {
    messages: input.messages,
    tools: input.tools,
    max_tokens: input.maxTokens,
    // Thinking tokens cost neurons and add delay
    chat_template_kwargs: { enable_thinking: false }
  });
}

function toModelToolCall(call: z.infer<typeof rawToolCallSchema>): ModelToolCall {
  const args = call.function?.arguments ?? call.arguments;

  return {
    name: call.function?.name ?? call.name ?? '',
    // Arguments arrive as JSON text or as an already parsed object depending on the model
    rawArgs: typeof args === 'string' ? args : JSON.stringify(args ?? {})
  };
}

function hasErrorCode(text: string, codes: string[]): boolean {
  return codes.some((code) => new RegExp(`\\b${code}\\b`).test(text));
}
