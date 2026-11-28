import { describe, expect, it } from 'vitest';
import type { AssistantEvent } from '../../../shared/assistant-contracts';
import type { ModelChunk, ModelClient } from '../../../worker/assistant/modelClient';
import { normalizeStream } from '../../../worker/assistant/normalizeStream';
import { getToolsForArea } from '../../../worker/tools/toolRegistry';

const TOOLS = getToolsForArea('sessions');

function scriptedClient(chunks: ModelChunk[]): ModelClient {
  return {
    async *stream() {
      yield* chunks;
    }
  };
}

async function run(chunks: ModelChunk[]): Promise<AssistantEvent[]> {
  const events: AssistantEvent[] = [];

  for await (const event of normalizeStream(
    scriptedClient(chunks).stream({ messages: [], tools: [], maxTokens: 1 }),
    TOOLS
  )) {
    events.push(event);
  }

  return events;
}

const PROPOSE: ModelChunk = {
  kind: 'tool_call',
  name: 'proposeSession',
  rawArgs: '{"action":"create","energyKwh":30}'
};
const FIND: ModelChunk = { kind: 'tool_call', name: 'findSessions', rawArgs: '{"limit":2}' };

function isTerminal(event: AssistantEvent): boolean {
  return event.type === 'done' || event.type === 'error' || event.type === 'tool_call';
}

describe('normalizeStream', () => {
  it('turns text into deltas and ends with done', async () => {
    expect(
      await run([
        { kind: 'text', text: 'Hi ' },
        { kind: 'text', text: 'there' }
      ])
    ).toEqual([
      { type: 'text_delta', text: 'Hi ' },
      { type: 'text_delta', text: 'there' },
      { type: 'done' }
    ]);
  });

  it('emits a proposal and then done', async () => {
    expect(await run([{ kind: 'text', text: 'Ok' }, PROPOSE])).toEqual([
      { type: 'text_delta', text: 'Ok' },
      {
        type: 'proposal',
        area: 'sessions',
        tool: 'proposeSession',
        args: { action: 'create', energyKwh: 30 }
      },
      { type: 'done' }
    ]);
  });

  it('ends the stream at a read tool call with no done', async () => {
    const events = await run([FIND, { kind: 'text', text: 'ignored' }]);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'tool_call',
      tool: 'findSessions',
      args: { limit: 2 }
    });
    expect(events[0].type === 'tool_call' && events[0].callId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('maps model errors to error codes and stops', async () => {
    const cases = [
      ['quota', 'quota_exhausted'],
      ['capacity', 'unavailable'],
      ['model', 'model_error']
    ] as const;

    for (const [error, code] of cases) {
      const events = await run([
        { kind: 'text', text: 'a' },
        { kind: 'error', error },
        { kind: 'text', text: 'b' }
      ]);

      expect(events).toEqual([
        { type: 'text_delta', text: 'a' },
        expect.objectContaining({ type: 'error', code })
      ]);
    }
  });

  it('turns invalid arguments or an unknown tool into a model error', async () => {
    const invalid = await run([
      { kind: 'tool_call', name: 'proposeSession', rawArgs: '{"action":"nope"}' }
    ]);
    const unknown = await run([{ kind: 'tool_call', name: 'deleteEverything', rawArgs: '{}' }]);

    expect(invalid).toEqual([expect.objectContaining({ type: 'error', code: 'model_error' })]);
    expect(unknown).toEqual([expect.objectContaining({ type: 'error', code: 'model_error' })]);
  });

  it('ignores tool calls past the per message limit', async () => {
    const events = await run([PROPOSE, PROPOSE, PROPOSE]);

    expect(events.filter((event) => event.type === 'proposal')).toHaveLength(2);
    expect(events.at(-1)).toEqual({ type: 'done' });
  });

  it('always ends with exactly one terminal event', async () => {
    const scripts: ModelChunk[][] = [
      [],
      [{ kind: 'text', text: 'a' }],
      [PROPOSE],
      [FIND],
      [PROPOSE, FIND],
      [{ kind: 'error', error: 'quota' }],
      [{ kind: 'tool_call', name: 'x', rawArgs: '{}' }, PROPOSE]
    ];

    for (const script of scripts) {
      const events = await run(script);

      expect(events.filter(isTerminal)).toHaveLength(1);
      expect(isTerminal(events.at(-1) as AssistantEvent)).toBe(true);
    }
  });
});
