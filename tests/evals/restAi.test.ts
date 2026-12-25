import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRestAi } from '../../evals/restAi';
import { createWorkersAiClient } from '../../worker/assistant/llmClient';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createRestAi', () => {
  it('hands the client the result inside the REST envelope', async () => {
    stubResponse(200, { success: true, errors: [], result: { response: 'hi' } });
    const client = createWorkersAiClient(createRestAi('account'), '@cf/model');

    const result = await client.run({ messages: [], maxTokens: 1 });

    expect(result).toMatchObject({ success: true, data: { text: 'hi' } });
  });

  // A used-up quota has to stop the run instead of failing every case left
  it('keeps the error code of a used-up quota', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubResponse(429, { success: false, errors: [{ code: 3036, message: 'limit' }], result: null });
    const client = createWorkersAiClient(createRestAi('account'), '@cf/model');

    const result = await client.run({ messages: [], maxTokens: 1 });

    expect(result).toMatchObject({ success: false, error: 'quota' });
  });
});

function stubResponse(status: number, body: unknown) {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
}
