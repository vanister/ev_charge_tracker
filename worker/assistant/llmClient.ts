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
  const workersAiClient: LlmClient = {
    run: (input) => runWithWorkersAi(ai, modelName, input)
  };

  return workersAiClient;
}

export function toLlmTools(tools: ToolDefinition[]): LlmTool[] {
  const llmTools = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: toModelSchema(tool.argsSchema)
  }));

  return llmTools;
}

export function parseWorkersAiResponse(raw: unknown): LlmOutput | undefined {
  const parsed = workersAiResponseSchema.safeParse(raw);

  if (!parsed.success) {
    return undefined;
  }

  const message = parsed.data.choices?.[0]?.message;
  const calls = parsed.data.tool_calls ?? message?.tool_calls ?? [];
  const response = parsed.data.response;
  // Output text is always a string, so an already parsed object goes back to JSON text
  const responseText =
    typeof response === 'string' ? response : response && JSON.stringify(response);

  const output: LlmOutput | undefined = {
    text: responseText ?? message?.content ?? '',
    toolCalls: calls.map(toLlmToolCall).filter((call) => !!call.name),
    usage: toLlmUsage(parsed.data.usage)
  };

  return output;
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

// The OpenAPI target writes nullable: true. Gemma's chat template skips the default anyOf with null,
// so the model would never see the field's type
function toModelSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _dialect, ...modelSchema } = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    // Zod's override works by changing the schema in place
    override: ({ zodSchema, jsonSchema }) => {
      markOptionalNullable(zodSchema, jsonSchema);
      fixExclusiveMinimum(jsonSchema);
    }
  });

  return modelSchema;
}

// Gemma leaves out a field it may send as null far more reliably than one that is only optional.
// With plain optional fields it often asks for the missing value instead of proposing
function markOptionalNullable(
  zodSchema: z.core.$ZodType,
  jsonSchema: Record<string, unknown>
): void {
  if (zodSchema instanceof z.ZodOptional) {
    jsonSchema.nullable = true;
  }
}

// The OpenAPI target writes positive() as minimum: 0 with exclusiveMinimum: true, which Workers AI
// rejects, since JSON Schema wants the number itself
function fixExclusiveMinimum(jsonSchema: Record<string, unknown>): void {
  if (jsonSchema.exclusiveMinimum !== true) {
    return;
  }

  jsonSchema.exclusiveMinimum = jsonSchema.minimum;
  delete jsonSchema.minimum;
}

async function runWithWorkersAi(ai: Ai, modelName: string, input: LlmInput): Promise<LlmResult> {
  try {
    const raw = await runModel(ai, modelName, input);
    const output = parseWorkersAiResponse(raw);

    const result: LlmResult = output ? success(output) : { ...failure('model'), error: 'model' };

    return result;
  } catch (error) {
    const result: LlmResult = { ...failure('model'), error: classifyAiError(error) };

    return result;
  }
}

// The binding's types do not list this model, so the untyped call is isolated here
function runModel(ai: Ai, modelName: string, input: LlmInput): Promise<unknown> {
  const run = ai.run.bind(ai) as unknown as (model: string, inputs: unknown) => Promise<unknown>;

  const response = run(modelName, {
    messages: input.messages,
    ...(input.tools && { tools: input.tools }),
    max_tokens: input.maxTokens,
    // Thinking tokens cost neurons and add delay
    chat_template_kwargs: { enable_thinking: false }
  });

  return response;
}

function toLlmToolCall(call: RawToolCall): LlmToolCall {
  const args = call.function?.arguments ?? call.arguments;

  const llmToolCall: LlmToolCall = {
    name: call.function?.name ?? call.name ?? '',
    // Arguments arrive as JSON text or as an already parsed object depending on the model
    rawArgs: typeof args === 'string' ? args : JSON.stringify(args ?? {})
  };

  return llmToolCall;
}

function toLlmUsage(usage: RawUsage): LlmUsage | undefined {
  if (!usage) {
    return undefined;
  }

  const llmUsage: LlmUsage | undefined = {
    inputTokens: usage.prompt_tokens,
    outputTokens: usage.completion_tokens,
    neurons: usage.neurons
  };

  return llmUsage;
}

function hasErrorCode(text: string, codes: string[]): boolean {
  const hasCode = codes.some((code) => new RegExp(`\\b${code}\\b`).test(text));

  return hasCode;
}
