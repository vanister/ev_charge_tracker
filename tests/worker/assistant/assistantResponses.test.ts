import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../worker/assistant/agentRegistry';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';

const AGENT = AGENTS.sessions;
const MODEL_ERROR = { type: 'error', code: 'model_error' };

function respond(rawArgs: string) {
  return toAssistantResponse({ text: '', toolCalls: [{ name: 'respond', rawArgs }] }, AGENT);
}

describe('toAssistantResponse', () => {
  it('turns a respond call into a final response', () => {
    expect(respond(' {"type":"answer","text":"You charged twice."} ')).toEqual({
      type: 'final',
      reply: { type: 'answer', text: 'You charged twice.' }
    });
  });

  it('drops a null proposal from an answer and ignores text next to the call', () => {
    const rawArgs = '{"type":"answer","text":"Hi","proposeSession":null}';
    const output = { text: 'Hi', toolCalls: [{ name: 'respond', rawArgs }] };

    expect(toAssistantResponse(output, AGENT)).toEqual({
      type: 'final',
      reply: { type: 'answer', text: 'Hi' }
    });
  });

  it('treats a null or empty session field as left out and keeps a null proposal text', () => {
    const reply = {
      type: 'proposal',
      text: null,
      proposeSession: {
        type: 'add',
        session: { energyKwh: 30, ratePerKwh: 0, odometer: null, notes: '', cost: 12 }
      }
    };

    expect(respond(JSON.stringify(reply))).toEqual({
      type: 'final',
      reply: {
        ...reply,
        proposeSession: { type: 'add', session: { energyKwh: 30, ratePerKwh: 0 } }
      }
    });
  });

  it('reads a proposal text written as the string "null" as null', () => {
    const reply = { type: 'proposal', proposeSession: { type: 'add', session: { energyKwh: 30 } } };

    expect(respond(JSON.stringify({ ...reply, text: 'null' }))).toEqual({
      type: 'final',
      reply: { ...reply, text: null }
    });
  });

  it('treats a null session as left out, so the app asks for what is missing', () => {
    const reply = { type: 'proposal', text: null, proposeSession: { type: 'add', session: null } };

    expect(respond(JSON.stringify(reply))).toEqual({
      type: 'final',
      reply: { ...reply, proposeSession: { type: 'add' } }
    });
  });

  it('returns a model error for args that are not JSON, a wrong type or a bad session field', () => {
    const proposal = (session: unknown) =>
      JSON.stringify({ type: 'proposal', text: null, proposeSession: { type: 'add', session } });

    expect(respond('How many kWh?')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"reply","text":"Hi"}')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"answer","text":"   "}')).toEqual(MODEL_ERROR);
    expect(respond(proposal({ chargedAt: 'yesterday' }))).toEqual(MODEL_ERROR);
  });

  it('returns a model error for anything but one respond call', () => {
    const rawArgs = '{"type":"answer","text":"Hi"}';
    const call = { name: 'respond', rawArgs };

    expect(toAssistantResponse({ text: rawArgs, toolCalls: [] }, AGENT)).toEqual(MODEL_ERROR);
    expect(toAssistantResponse({ text: '', toolCalls: [call, call] }, AGENT)).toEqual(MODEL_ERROR);
    expect(
      toAssistantResponse({ text: '', toolCalls: [{ name: 'findSessions', rawArgs }] }, AGENT)
    ).toEqual(MODEL_ERROR);
  });
});
