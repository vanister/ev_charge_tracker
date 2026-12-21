import { describe, expect, it } from 'vitest';
import { AGENTS } from '../../../worker/assistant/agentRegistry';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';

const AGENT = AGENTS.sessions;
const MODEL_ERROR = { type: 'error', code: 'model_error' };

function respond(text: string) {
  return toAssistantResponse({ text, toolCalls: [] }, AGENT);
}

describe('toAssistantResponse', () => {
  it('turns a JSON reply into a final response', () => {
    expect(respond(' {"type":"answer","text":"You charged twice."} ')).toEqual({
      type: 'final',
      reply: { type: 'answer', text: 'You charged twice.' }
    });
  });

  it('reads JSON wrapped in a code fence', () => {
    const final = { type: 'final', reply: { type: 'question', text: 'How many kWh?' } };

    expect(respond('```json\n{"type":"question","text":"How many kWh?"}\n```')).toEqual(final);
    expect(respond('```JSON\n{"type":"question","text":"How many kWh?"}\n```')).toEqual(final);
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

  it('treats a null session as left out, so the app asks for what is missing', () => {
    const reply = { type: 'proposal', text: null, proposeSession: { type: 'add', session: null } };

    expect(respond(JSON.stringify(reply))).toEqual({
      type: 'final',
      reply: { ...reply, proposeSession: { type: 'add' } }
    });
  });

  it('returns a model error for prose, a wrong type, a bad session field or a tool call', () => {
    const proposal = (session: unknown) =>
      JSON.stringify({ type: 'proposal', text: null, proposeSession: { type: 'add', session } });

    expect(respond('How many kWh?')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"reply","text":"Hi"}')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"answer","text":""}')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"answer","text":"   "}')).toEqual(MODEL_ERROR);
    expect(respond(proposal({ chargedAt: 'yesterday' }))).toEqual(MODEL_ERROR);
    expect(
      toAssistantResponse({ text: '', toolCalls: [{ name: 'findSessions', rawArgs: '{}' }] }, AGENT)
    ).toEqual(MODEL_ERROR);
  });
});
