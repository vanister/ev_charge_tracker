import { z } from 'zod';
import { parseJson } from './jsonUtils';

export type ModelToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type ModelMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: ModelToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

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

export type ModelErrorKind = 'quota' | 'capacity' | 'model';

export type ModelChunk =
  | { kind: 'text'; text: string }
  | { kind: 'tool_call'; name: string; rawArgs: string }
  | { kind: 'error'; error: ModelErrorKind };

export interface ModelClient {
  stream(input: ModelInput): AsyncIterable<ModelChunk>;
}

export type WorkersAiPiece =
  | { kind: 'text'; text: string }
  | { kind: 'tool_fragment'; index: number; name?: string; argsFragment: string }
  | { kind: 'end' };

export type ToolCallState = ReadonlyMap<number, { name: string; rawArgs: string }>;

// Codes from the Workers AI errors page
export const QUOTA_ERROR_CODES = ['3036'];
export const CAPACITY_ERROR_CODES = ['3040'];

const DATA_PREFIX = 'data:';
const END_MARKER = '[DONE]';

const toolCallFragmentSchema = z.object({
  index: z.number().optional(),
  function: z
    .object({
      name: z.string().nullish(),
      arguments: z.union([z.string(), z.record(z.string(), z.unknown())]).nullish()
    })
    .optional()
});

const streamPayloadSchema = z.object({
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            tool_calls: z.array(toolCallFragmentSchema).nullish()
          })
          .optional()
      })
    )
    .optional(),
  // Older Workers AI streams put the text at the top level
  response: z.string().nullish()
});

function toFragmentPieces(fragments: z.infer<typeof toolCallFragmentSchema>[]): WorkersAiPiece[] {
  return fragments.flatMap((fragment): WorkersAiPiece[] => {
    if (!fragment.function) {
      return [];
    }

    const args = fragment.function.arguments;

    return [
      {
        kind: 'tool_fragment',
        index: fragment.index ?? 0,
        name: fragment.function.name ?? undefined,
        // Some models send the arguments as one complete object instead of text fragments
        argsFragment: typeof args === 'string' ? args : args ? JSON.stringify(args) : ''
      }
    ];
  });
}

export function parseWorkersAiChunk(line: string): WorkersAiPiece[] {
  const trimmed = line.trim();

  if (!trimmed.startsWith(DATA_PREFIX)) {
    return [];
  }

  const payload = trimmed.slice(DATA_PREFIX.length).trim();

  if (payload === END_MARKER) {
    return [{ kind: 'end' }];
  }

  const json = parseJson(payload);

  if (!json.success) {
    return [];
  }

  const parsed = streamPayloadSchema.safeParse(json.data);

  if (!parsed.success) {
    return [];
  }

  const delta = parsed.data.choices?.[0]?.delta;
  const text = delta?.content || parsed.data.response || '';
  const textPieces: WorkersAiPiece[] = text ? [{ kind: 'text', text }] : [];

  return [...textPieces, ...toFragmentPieces(delta?.tool_calls ?? [])];
}

export function addToolFragment(
  state: ToolCallState,
  piece: Extract<WorkersAiPiece, { kind: 'tool_fragment' }>
): ToolCallState {
  const current = state.get(piece.index) ?? { name: '', rawArgs: '' };

  return new Map(state).set(piece.index, {
    name: piece.name || current.name,
    rawArgs: current.rawArgs + piece.argsFragment
  });
}

export function flushToolCalls(state: ToolCallState): ModelChunk[] {
  return [...state.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, call]) => ({ kind: 'tool_call', name: call.name, rawArgs: call.rawArgs }));
}

function hasErrorCode(text: string, codes: string[]): boolean {
  return codes.some((code) => new RegExp(`\\b${code}\\b`).test(text));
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

async function* readLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      // The last piece may be an incomplete line, so keep it for the next read
      buffer = lines.pop() ?? '';

      yield* lines;
    }

    if (buffer) {
      yield buffer;
    }
  } finally {
    reader.releaseLock();
  }
}

// The binding's types do not list this model, so the call is isolated here
function runModel(ai: Ai, modelName: string, input: ModelInput): Promise<unknown> {
  const run = ai.run.bind(ai) as unknown as (model: string, inputs: unknown) => Promise<unknown>;

  return run(modelName, {
    messages: input.messages,
    tools: input.tools.map((tool) => ({ type: 'function', function: tool })),
    stream: true,
    max_completion_tokens: input.maxTokens,
    // Thinking tokens cost neurons and add delay
    chat_template_kwargs: { enable_thinking: false }
  });
}

async function* streamWorkersAi(
  ai: Ai,
  modelName: string,
  input: ModelInput
): AsyncGenerator<ModelChunk> {
  let toolCalls: ToolCallState = new Map();

  try {
    const response = await runModel(ai, modelName, input);

    if (!(response instanceof ReadableStream)) {
      yield { kind: 'error', error: 'model' };
      return;
    }

    for await (const line of readLines(response)) {
      const pieces = parseWorkersAiChunk(line);

      for (const piece of pieces) {
        if (piece.kind === 'text') {
          yield { kind: 'text', text: piece.text };
        }

        if (piece.kind === 'tool_fragment') {
          toolCalls = addToolFragment(toolCalls, piece);
        }
      }

      if (pieces.some((piece) => piece.kind === 'end')) {
        break;
      }
    }
  } catch (error) {
    yield { kind: 'error', error: classifyAiError(error) };
    return;
  }

  yield* flushToolCalls(toolCalls);
}

export function createWorkersAiClient(ai: Ai, modelName: string): ModelClient {
  return { stream: (input) => streamWorkersAi(ai, modelName, input) };
}
