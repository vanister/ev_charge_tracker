import type { AssistantEvent, ErrorCode } from '../../shared/assistant-contracts';
import type {
  FindSessionsArgs,
  ProposeSessionArgs,
  ToolDefinition
} from '../../shared/assistant-tools';
import { MAX_TOOL_CALLS_PER_MESSAGE } from './assistantLimits';
import { createErrorEvent } from './errorEvents';
import type { ModelChunk, ModelErrorKind } from './modelClient';
import { validateToolArgs } from './validateToolArgs';

type ToolCallChunk = Extract<ModelChunk, { kind: 'tool_call' }>;

type ToolOutcome = { event: AssistantEvent; isTerminal: boolean };

const ERROR_CODES: Record<ModelErrorKind, ErrorCode> = {
  quota: 'quota_exhausted',
  capacity: 'unavailable',
  model: 'model_error'
};

const MODEL_ERROR: ToolOutcome = { event: createErrorEvent('model_error'), isTerminal: true };

function toToolOutcome(chunk: ToolCallChunk, tools: ToolDefinition[]): ToolOutcome {
  const tool = tools.find((candidate) => candidate.name === chunk.name);

  if (!tool) {
    return MODEL_ERROR;
  }

  const args = validateToolArgs(tool, chunk.rawArgs);

  if (!args.success) {
    return MODEL_ERROR;
  }

  // A read tool ends the stream so the client can run it and answer in a follow-up request
  if (tool.kind === 'read') {
    return {
      event: {
        type: 'tool_call',
        callId: crypto.randomUUID(),
        tool: 'findSessions',
        args: args.data as FindSessionsArgs
      },
      isTerminal: true
    };
  }

  return {
    event: {
      type: 'proposal',
      area: tool.area,
      tool: 'proposeSession',
      args: args.data as ProposeSessionArgs
    },
    isTerminal: false
  };
}

export async function* normalizeStream(
  chunks: AsyncIterable<ModelChunk>,
  tools: ToolDefinition[]
): AsyncGenerator<AssistantEvent> {
  let toolCalls = 0;

  for await (const chunk of chunks) {
    if (chunk.kind === 'text') {
      yield { type: 'text_delta', text: chunk.text };
      continue;
    }

    if (chunk.kind === 'error') {
      yield createErrorEvent(ERROR_CODES[chunk.error]);
      return;
    }

    toolCalls += 1;

    if (toolCalls > MAX_TOOL_CALLS_PER_MESSAGE) {
      continue;
    }

    const outcome = toToolOutcome(chunk, tools);

    yield outcome.event;

    if (outcome.isTerminal) {
      return;
    }
  }

  yield { type: 'done' };
}
