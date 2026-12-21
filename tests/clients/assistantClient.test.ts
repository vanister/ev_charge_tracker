import { describe, expect, it } from 'vitest';
import type { AssistantRequest } from '../../shared/assistant-types';
import { postAssistantMessage } from '../../app/clients/assistantClient';

const REQUEST: AssistantRequest = {
  area: 'sessions',
  message: 'hi',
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
const FINAL = { type: 'final', reply: { type: 'answer', text: 'ok' } };

function fetchReturning(body: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status
    })) as unknown as typeof fetch;
}

describe('postAssistantMessage', () => {
  it('posts the request as json to the assistant endpoint', async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify(FINAL));
    }) as unknown as typeof fetch;

    expect(await postAssistantMessage(REQUEST, fetchFn)).toEqual({
      success: true,
      data: FINAL
    });
    expect(seen?.url).toBe('/api/assistant');
    expect(seen?.init?.method).toBe('POST');
    expect(JSON.parse(`${seen?.init?.body}`)).toEqual(REQUEST);
  });

  it('fails for a non OK status, a network error, bad json or an unexpected shape', async () => {
    const failing = (async () => {
      throw new TypeError('network down');
    }) as unknown as typeof fetch;

    expect(await postAssistantMessage(REQUEST, fetchReturning({}, 500))).toEqual({
      success: false,
      error: 'Assistant request failed (500)'
    });
    expect((await postAssistantMessage(REQUEST, failing)).success).toBe(false);
    expect((await postAssistantMessage(REQUEST, fetchReturning('{oops'))).success).toBe(false);
    expect(
      (
        await postAssistantMessage(
          REQUEST,
          fetchReturning({ type: 'final', reply: { type: 'proposal', text: null } })
        )
      ).success
    ).toBe(false);
  });
});
