import { describe, expect, it } from 'vitest';
import {
  addToolFragment,
  classifyAiError,
  createWorkersAiClient,
  flushToolCalls,
  parseWorkersAiChunk,
  type ModelChunk,
  type ModelInput,
  type ToolCallState
} from '../../../worker/assistant/modelClient';
import { SAMPLE_STREAM } from '../__fixtures__/workersAiStream';

const INPUT: ModelInput = { messages: [], tools: [], maxTokens: 10 };

function fakeAi(response: unknown): Ai {
  return { run: async () => response } as unknown as Ai;
}

function toStream(text: string, chunkSize = 17): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  const slices = Array.from({ length: Math.ceil(bytes.length / chunkSize) }, (_, i) =>
    bytes.slice(i * chunkSize, (i + 1) * chunkSize)
  );

  return new ReadableStream({
    start(controller) {
      slices.forEach((slice) => controller.enqueue(slice));
      controller.close();
    }
  });
}

async function collect(iterable: AsyncIterable<ModelChunk>): Promise<ModelChunk[]> {
  const chunks: ModelChunk[] = [];

  for await (const chunk of iterable) {
    chunks.push(chunk);
  }

  return chunks;
}

describe('parseWorkersAiChunk', () => {
  it('parses a text delta', () => {
    const line = 'data: {"choices":[{"index":0,"delta":{"content":"Hello"}}]}';

    expect(parseWorkersAiChunk(line)).toEqual([{ kind: 'text', text: 'Hello' }]);
  });

  it('parses a tool call fragment', () => {
    const line =
      'data: {"choices":[{"delta":{"tool_calls":[{"index":1,"function":{"name":"findSessions","arguments":"{}"}}]}}]}';

    expect(parseWorkersAiChunk(line)).toEqual([
      { kind: 'tool_fragment', index: 1, name: 'findSessions', argsFragment: '{}' }
    ]);
  });

  it('serializes arguments sent as an object', () => {
    const line =
      'data: {"choices":[{"delta":{"tool_calls":[{"function":{"name":"findSessions","arguments":{"limit":2}}}]}}]}';

    expect(parseWorkersAiChunk(line)).toEqual([
      { kind: 'tool_fragment', index: 0, name: 'findSessions', argsFragment: '{"limit":2}' }
    ]);
  });

  it('reads the older top-level response field', () => {
    expect(parseWorkersAiChunk('data: {"response":"Hi"}')).toEqual([{ kind: 'text', text: 'Hi' }]);
  });

  it('recognizes the end marker', () => {
    expect(parseWorkersAiChunk('data: [DONE]')).toEqual([{ kind: 'end' }]);
  });

  it('ignores blank lines, other fields and malformed json', () => {
    expect(parseWorkersAiChunk('')).toEqual([]);
    expect(parseWorkersAiChunk('event: ping')).toEqual([]);
    expect(parseWorkersAiChunk('data: {not json')).toEqual([]);
  });
});

describe('tool call accumulator', () => {
  it('joins fragments by index without mutating earlier state', () => {
    const empty: ToolCallState = new Map();
    const first = addToolFragment(empty, {
      kind: 'tool_fragment',
      index: 0,
      name: 'proposeSession',
      argsFragment: '{"action"'
    });
    const second = addToolFragment(first, {
      kind: 'tool_fragment',
      index: 0,
      argsFragment: ':"create"}'
    });

    expect(empty.size).toBe(0);
    expect(flushToolCalls(first)).toEqual([
      { kind: 'tool_call', name: 'proposeSession', rawArgs: '{"action"' }
    ]);
    expect(flushToolCalls(second)).toEqual([
      { kind: 'tool_call', name: 'proposeSession', rawArgs: '{"action":"create"}' }
    ]);
  });
});

describe('classifyAiError', () => {
  it('maps the documented codes', () => {
    expect(classifyAiError(new Error('3036: You have used up your daily free allocation'))).toBe(
      'quota'
    );
    expect(classifyAiError(new Error('3040: Capacity temporarily exceeded'))).toBe('capacity');
    expect(classifyAiError(new Error('boom'))).toBe('model');
  });
});

describe('createWorkersAiClient', () => {
  it('streams text then the joined tool call, even when lines split across reads', async () => {
    const client = createWorkersAiClient(fakeAi(toStream(SAMPLE_STREAM)), 'model');

    expect(await collect(client.stream(INPUT))).toEqual([
      { kind: 'text', text: 'Logging ' },
      { kind: 'text', text: 'that now.' },
      { kind: 'tool_call', name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30}' }
    ]);
  });

  it('maps a thrown quota error to an error chunk', async () => {
    const ai = {
      run: async () => {
        throw new Error('3036: daily free allocation used up');
      }
    } as unknown as Ai;

    expect(await collect(createWorkersAiClient(ai, 'model').stream(INPUT))).toEqual([
      { kind: 'error', error: 'quota' }
    ]);
  });

  it('treats a non-stream response as a model error', async () => {
    const client = createWorkersAiClient(fakeAi({ response: 'x' }), 'model');

    expect(await collect(client.stream(INPUT))).toEqual([{ kind: 'error', error: 'model' }]);
  });
});
