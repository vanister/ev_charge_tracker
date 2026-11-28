import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantEvent, AssistantRequest } from '../../../shared/assistant-contracts';
import { MAX_REQUEST_BYTES } from '../../../worker/assistant/assistantLimits';
import { handleAssistantRequest } from '../../../worker/assistant/assistantEndpoint';
import type { ModelChunk, ModelClient, ModelInput } from '../../../worker/assistant/modelClient';

const REQUEST: AssistantRequest = {
  area: 'sessions',
  message: 'secret message text',
  history: [],
  context: { now: '2026-11-28T09:30', timeZone: 'UTC', mode: 'add', vehicles: [], locations: [] }
};

function fakeEnv(enabled = 'true'): Env {
  return {
    ASSISTANT_ENABLED: enabled,
    ASSISTANT_RATE_LIMIT: { limit: async () => ({ success: true }) }
  } as unknown as Env;
}

function fakeModel(chunks: ModelChunk[], onInput?: (input: ModelInput) => void): ModelClient {
  return {
    async *stream(input) {
      onInput?.(input);
      yield* chunks;
    }
  };
}

function post(body: unknown, init: RequestInit = {}): Request {
  return new Request('https://example.test/api/assistant', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...init
  });
}

async function readEvents(response: Response): Promise<AssistantEvent[]> {
  const text = await response.text();

  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

describe('handleAssistantRequest', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('streams ndjson events for a happy path with no caching', async () => {
    let modelInput: ModelInput | undefined;
    const model = fakeModel(
      [
        { kind: 'text', text: 'Logging it.' },
        { kind: 'tool_call', name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30}' }
      ],
      (input) => (modelInput = input)
    );

    const response = await handleAssistantRequest(post(REQUEST), fakeEnv(), { model });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/x-ndjson');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await readEvents(response)).toEqual([
      { type: 'text_delta', text: 'Logging it.' },
      {
        type: 'proposal',
        area: 'sessions',
        tool: 'proposeSession',
        args: { action: 'create', energyKwh: 30 }
      },
      { type: 'done' }
    ]);
    expect(modelInput?.tools.map((tool) => tool.name)).toEqual(['proposeSession', 'findSessions']);
    expect(modelInput?.messages.at(-1)?.content).toContain('secret message text');
  });

  it('returns a single disabled error without calling the model', async () => {
    let called = false;
    const model = fakeModel([], () => (called = true));
    const response = await handleAssistantRequest(post(REQUEST), fakeEnv('false'), { model });

    expect(response.status).toBe(200);
    expect(await readEvents(response)).toEqual([
      expect.objectContaining({ type: 'error', code: 'disabled' })
    ]);
    expect(called).toBe(false);
  });

  it('rejects an oversize body by declared length and by actual size', async () => {
    const declared = post(REQUEST, { headers: { 'Content-Length': `${MAX_REQUEST_BYTES + 1}` } });
    const actual = post(`${' '.repeat(MAX_REQUEST_BYTES + 1)}{}`);

    for (const request of [declared, actual]) {
      const response = await handleAssistantRequest(request, fakeEnv(), { model: fakeModel([]) });

      expect(await readEvents(response)).toEqual([
        expect.objectContaining({ code: 'invalid_request' })
      ]);
    }
  });

  it('rejects bad json, bad shapes, long messages and empty requests', async () => {
    const bodies = [
      '{not json',
      { ...REQUEST, area: 'vehicles' },
      { ...REQUEST, message: 'x'.repeat(501) },
      { ...REQUEST, message: undefined }
    ];

    for (const body of bodies) {
      const response = await handleAssistantRequest(post(body), fakeEnv(), {
        model: fakeModel([])
      });

      expect(await readEvents(response)).toEqual([
        expect.objectContaining({ type: 'error', code: 'invalid_request' })
      ]);
    }
  });

  it('answers a wrong method with 405', async () => {
    const response = await handleAssistantRequest(
      new Request('https://example.test/api/assistant'),
      fakeEnv(),
      {
        model: fakeModel([])
      }
    );

    expect(response.status).toBe(405);
  });

  it('turns a throwing model into a model error event', async () => {
    const model: ModelClient = {
      // eslint-disable-next-line require-yield
      async *stream() {
        throw new Error('boom');
      }
    };

    const response = await handleAssistantRequest(post(REQUEST), fakeEnv(), { model });

    expect(await readEvents(response)).toEqual([
      expect.objectContaining({ type: 'error', code: 'model_error' })
    ]);
  });

  it('logs counts and versions once per request and never the message content', async () => {
    const model = fakeModel([
      {
        kind: 'tool_call',
        name: 'proposeSession',
        rawArgs: '{"action":"create","energyKwh":30,"notes":"private note"}'
      }
    ]);

    await readEvents(await handleAssistantRequest(post(REQUEST), fakeEnv(), { model }));

    expect(logSpy).toHaveBeenCalledTimes(1);

    const line = `${logSpy.mock.calls[0][0]}`;

    expect(JSON.parse(line)).toMatchObject({
      area: 'sessions',
      outcome: 'ok',
      proposals: 1,
      toolCalls: 0
    });
    expect(JSON.parse(line)).toHaveProperty('promptVersion');
    expect(JSON.parse(line)).toHaveProperty('toolsVersion');
    expect(line).not.toContain('secret message text');
    expect(line).not.toContain('private note');
  });
});
