import { describe, expect, it } from 'vitest';
import type { AssistantEvent, AssistantRequest } from '../../shared/assistant-contracts';
import { streamAssistant } from '../../src/utilities/assistantClient';
import type { Result } from '../../src/types/shared-types';

const REQUEST: AssistantRequest = {
  area: 'sessions',
  message: 'hi',
  history: [],
  context: { now: '2026-11-28T09:30', timeZone: 'UTC', mode: 'add', vehicles: [], locations: [] }
};

function chunkedResponse(parts: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      parts.forEach((part) => controller.enqueue(encoder.encode(part)));
      controller.close();
    }
  });

  return new Response(body, { status });
}

async function collect(
  fetchFn: typeof fetch,
  signal?: AbortSignal
): Promise<Result<AssistantEvent>[]> {
  const results: Result<AssistantEvent>[] = [];

  for await (const result of streamAssistant(REQUEST, fetchFn, signal)) {
    results.push(result);
  }

  return results;
}

describe('streamAssistant', () => {
  it('posts the request as json to the assistant endpoint', async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return chunkedResponse(['{"type":"done"}\n']);
    }) as unknown as typeof fetch;

    await collect(fetchFn);

    expect(seen?.url).toBe('/api/assistant');
    expect(seen?.init?.method).toBe('POST');
    expect(JSON.parse(`${seen?.init?.body}`)).toEqual(REQUEST);
  });

  it('parses events whose lines are split across chunks', async () => {
    const line1 = '{"type":"text_delta","text":"Hello"}';
    const line2 = '{"type":"done"}';
    const fetchFn = (async () =>
      chunkedResponse([
        line1.slice(0, 10),
        `${line1.slice(10)}\n${line2.slice(0, 5)}`,
        `${line2.slice(5)}\n`
      ])) as unknown as typeof fetch;

    expect(await collect(fetchFn)).toEqual([
      { success: true, data: { type: 'text_delta', text: 'Hello' } },
      { success: true, data: { type: 'done' } }
    ]);
  });

  it('reads a final line that has no trailing newline', async () => {
    const fetchFn = (async () => chunkedResponse(['{"type":"done"}'])) as unknown as typeof fetch;

    expect(await collect(fetchFn)).toEqual([{ success: true, data: { type: 'done' } }]);
  });

  it('yields a failure for a malformed line and stops', async () => {
    const fetchFn = (async () =>
      chunkedResponse([
        '{"type":"text_delta","text":"a"}\n',
        '{oops\n',
        '{"type":"done"}\n'
      ])) as unknown as typeof fetch;
    const results = await collect(fetchFn);

    expect(results).toHaveLength(2);
    expect(results[0].success).toBe(true);
    expect(results[1].success).toBe(false);
  });

  it('yields a failure for a non OK status', async () => {
    const fetchFn = (async () => chunkedResponse([], 500)) as unknown as typeof fetch;

    expect(await collect(fetchFn)).toEqual([
      { success: false, error: 'Assistant request failed (500)' }
    ]);
  });

  it('yields a failure for a network error', async () => {
    const fetchFn = (async () => {
      throw new TypeError('network down');
    }) as unknown as typeof fetch;

    const results = await collect(fetchFn);

    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(false);
  });

  it('ends silently when aborted', async () => {
    const controller = new AbortController();
    const fetchFn = (async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    }) as unknown as typeof fetch;

    expect(await collect(fetchFn, controller.signal)).toEqual([]);
  });
});
