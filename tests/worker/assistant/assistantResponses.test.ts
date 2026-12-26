import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../worker/assistant/agentRegistry';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';

const AGENT = AGENTS.sessions;
const MODEL_ERROR = { type: 'error', code: 'model_error' };

function respond(rawArgs: string) {
  return toAssistantResponse({ text: '', toolCalls: [{ name: 'respond', rawArgs }] }, AGENT);
}

function propose(proposeSession: unknown) {
  const rawArgs = JSON.stringify(proposeSession);

  return toAssistantResponse({ text: '', toolCalls: [{ name: 'proposeSession', rawArgs }] }, AGENT);
}

describe('toAssistantResponse', () => {
  it('turns a respond call into a final response', () => {
    expect(respond(' {"type":"answer","text":"You charged twice."} ')).toEqual({
      type: 'final',
      reply: { type: 'answer', text: 'You charged twice.' }
    });
  });

  it('ignores text next to the call', () => {
    const rawArgs = '{"type":"answer","text":"Hi"}';

    expect(
      toAssistantResponse({ text: 'Hello', toolCalls: [{ name: 'respond', rawArgs }] }, AGENT)
    ).toEqual({ type: 'final', reply: { type: 'answer', text: 'Hi' } });
  });

  it('turns a proposeSession call into a proposal, with null or empty fields left out', () => {
    const session = { energyKwh: 30, ratePerKwh: 0, odometer: null, notes: '', cost: 12 };

    expect(propose({ type: 'add', session })).toEqual({
      type: 'final',
      reply: {
        type: 'proposal',
        text: null,
        proposeSession: { type: 'add', session: { energyKwh: 30, ratePerKwh: 0 } }
      }
    });
  });

  it('treats a null session as left out, so the app asks for what is missing', () => {
    expect(propose({ type: 'add', session: null })).toEqual({
      type: 'final',
      reply: { type: 'proposal', text: null, proposeSession: { type: 'add' } }
    });
  });

  it('returns a model error for args that are not JSON, a wrong type or a bad session field', () => {
    expect(respond('How many kWh?')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"reply","text":"Hi"}')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"answer","text":"   "}')).toEqual(MODEL_ERROR);
    expect(propose({ type: 'add', session: { chargedAt: 'yesterday' } })).toEqual(MODEL_ERROR);
  });

  it('turns a findSessions call into a lookup, and rejects a date it cannot read', () => {
    const find = (args: unknown) =>
      toAssistantResponse(
        { text: '', toolCalls: [{ name: 'findSessions', rawArgs: JSON.stringify(args) }] },
        AGENT
      );

    expect(find({ from: '2026-06-01', limit: null })).toEqual({
      type: 'final',
      reply: { type: 'lookup', findSessions: { from: '2026-06-01' } }
    });
    expect(find({ from: 'june' })).toEqual(MODEL_ERROR);
  });

  it('returns a model error for no call, two calls or an unknown tool', () => {
    const rawArgs = '{"type":"answer","text":"Hi"}';
    const call = { name: 'respond', rawArgs };

    expect(toAssistantResponse({ text: rawArgs, toolCalls: [] }, AGENT)).toEqual(MODEL_ERROR);
    expect(toAssistantResponse({ text: '', toolCalls: [call, call] }, AGENT)).toEqual(MODEL_ERROR);
    expect(
      toAssistantResponse({ text: '', toolCalls: [{ name: 'deleteSessions', rawArgs }] }, AGENT)
    ).toEqual(MODEL_ERROR);
  });
});
