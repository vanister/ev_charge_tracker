import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantRequest } from '../../../shared/assistant-types';
import {
  readAssistantConfig,
  type AssistantConfig
} from '../../../worker/assistant/assistantConfig';
import { handleAssistantRequest } from '../../../worker/assistant/assistantEndpoint';
import type {
  LlmClient,
  LlmInput,
  LlmOutput,
  LlmResult
} from '../../../worker/assistant/llm-types';
import { SESSIONS_PROMPT } from '../../../worker/assistant/prompts/sessions';
import type { AssistantDeps } from '../../../worker/assistant/run-assistant-types';
import type { Env } from '../../../worker/worker-types';

const REQUEST: AssistantRequest = {
  area: 'sessions',
  message: 'secret message text',
  history: [],
  context: {
    now: '2026-11-28T09:30',
    dayOfWeek: 'Saturday',
    defaults: {},
    timeZone: 'UTC',
    vehicles: [],
    locations: [],
    sessions: [],
    hasMoreSessions: false
  }
};

function fakeEnv(vars: Partial<Env> = {}): Env {
  return {
    ASSISTANT_ENABLED: 'true',
    ASSISTANT_RATE_LIMIT: { limit: async () => ({ success: true }) },
    ...vars
  } as unknown as Env;
}

function fakeLlm(result: LlmResult, onInput?: (input: LlmInput) => void): LlmClient {
  return {
    run: async (input) => {
      onInput?.(input);
      return result;
    }
  };
}

const ANSWER = { type: 'answer', text: 'Hello' };
const OK_LLM = fakeLlm({ success: true, data: respondOutput(ANSWER) });

function respondOutput(reply: unknown): LlmOutput {
  return { text: '', toolCalls: [{ name: 'respond', rawArgs: JSON.stringify(reply) }] };
}

function deps(llm: LlmClient = OK_LLM, config: Partial<AssistantConfig> = {}): AssistantDeps {
  return { llm, config: { ...readAssistantConfig(fakeEnv()), ...config } };
}

function post(body: unknown, init: RequestInit = {}): Request {
  return new Request('https://example.test/api/assistant', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...init
  });
}

describe('handleAssistantRequest', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('returns one JSON response with no caching for a proposal', async () => {
    let llmInput: LlmInput | undefined;
    const proposal = {
      type: 'proposal',
      text: null,
      proposeSession: { type: 'add', session: { energyKwh: 30 } }
    };
    const llm = fakeLlm(
      { success: true, data: respondOutput(proposal) },
      (input) => (llmInput = input)
    );

    const response = await handleAssistantRequest(post(REQUEST), fakeEnv(), deps(llm));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ type: 'final', reply: proposal });
    expect(llmInput?.tools).toHaveLength(1);
    expect(llmInput?.maxTokens).toBe(512);
  });

  it('uses the max output tokens from the config', async () => {
    let llmInput: LlmInput | undefined;
    const llm = fakeLlm(
      { success: true, data: { text: 'ok', toolCalls: [] } },
      (input) => (llmInput = input)
    );

    await handleAssistantRequest(post(REQUEST), fakeEnv(), deps(llm, { maxOutputTokens: 128 }));

    expect(llmInput?.maxTokens).toBe(128);
  });

  it('returns disabled without calling the model', async () => {
    let called = false;
    const llm = fakeLlm(
      { success: true, data: { text: 'x', toolCalls: [] } },
      () => (called = true)
    );
    const response = await handleAssistantRequest(
      post(REQUEST),
      fakeEnv({ ASSISTANT_ENABLED: 'false' }),
      deps(llm)
    );

    expect(await response.json()).toMatchObject({ type: 'error', code: 'disabled' });
    expect(called).toBe(false);
  });

  it('rejects an oversize body by declared length and by actual size', async () => {
    const declared = post(REQUEST, { headers: { 'Content-Length': '1001' } });
    const actual = post(`${' '.repeat(1001)}{}`);

    for (const request of [declared, actual]) {
      const response = await handleAssistantRequest(
        request,
        fakeEnv(),
        deps(OK_LLM, { maxRequestBytes: 1000 })
      );

      expect(await response.json()).toMatchObject({ type: 'error', code: 'invalid_request' });
    }
  });

  it('accepts a request at the schema limits under the default size cap', async () => {
    const id = 'x'.repeat(40);
    const ref = { id, name: 'n'.repeat(100) };
    const session = {
      id,
      vehicleId: id,
      locationId: id,
      energyKwh: 123.456,
      ratePerKwh: 0.123,
      chargedAt: '2026-11-28T09:30',
      dayOfWeek: 'Wednesday',
      notes: 'z'.repeat(200)
    };
    const body = {
      ...REQUEST,
      message: 'm'.repeat(500),
      history: Array.from({ length: 12 }, () => ({
        role: 'assistant',
        reply: { type: 'answer', text: 'a'.repeat(2000) }
      })),
      context: {
        ...REQUEST.context,
        dayOfWeek: 'Wednesday',
        defaults: { vehicleId: id, locationId: id },
        vehicles: Array(50).fill(ref),
        locations: Array(50).fill(ref),
        sessions: Array(30).fill(session)
      }
    };
    const response = await handleAssistantRequest(post(body), fakeEnv(), deps());

    expect(await response.json()).toEqual({ type: 'final', reply: ANSWER });
  });

  it('rejects bad json, bad shapes, long messages and a missing message', async () => {
    const bodies = [
      '{not json',
      { ...REQUEST, area: 'vehicles' },
      { ...REQUEST, message: 'x'.repeat(501) },
      { ...REQUEST, message: undefined },
      { ...REQUEST, context: { ...REQUEST.context, hasMoreSessions: undefined } }
    ];

    for (const body of bodies) {
      const response = await handleAssistantRequest(post(body), fakeEnv(), deps());

      expect(await response.json()).toMatchObject({ type: 'error', code: 'invalid_request' });
    }
  });

  it('maps a model failure to its error code', async () => {
    const llm = fakeLlm({ success: false, error: 'quota' });
    const response = await handleAssistantRequest(post(REQUEST), fakeEnv(), deps(llm));

    expect(await response.json()).toMatchObject({ type: 'error', code: 'quota_exhausted' });
  });

  it('answers a wrong method with 405', async () => {
    const response = await handleAssistantRequest(
      new Request('https://example.test/api/assistant'),
      fakeEnv(),
      deps()
    );

    expect(response.status).toBe(405);
  });

  it('logs the outcome and versions once and never the message content', async () => {
    const llm = fakeLlm({
      success: true,
      data: {
        ...respondOutput({
          type: 'proposal',
          text: null,
          proposeSession: { type: 'add', session: { notes: 'private note' } }
        }),
        usage: { inputTokens: 1234, outputTokens: 56, neurons: 7.89 }
      }
    });

    await handleAssistantRequest(post(REQUEST), fakeEnv(), deps(llm));

    expect(logSpy).toHaveBeenCalledTimes(1);

    const line = `${logSpy.mock.calls[0][0]}`;

    expect(JSON.parse(line)).toMatchObject({
      area: 'sessions',
      outcome: 'proposal',
      model: '@cf/google/gemma-4-26b-a4b-it'
    });
    expect(JSON.parse(line)).toHaveProperty('promptVersion', SESSIONS_PROMPT.version);
    expect(line).not.toContain('secret message text');
    expect(line).not.toContain('private note');
    expect(JSON.parse(line)).not.toHaveProperty('usage');
    expect(line).not.toContain('1234');
  });
});
