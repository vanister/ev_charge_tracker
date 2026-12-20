import { describe, expect, it } from 'vitest';
import { AREAS } from '../../../worker/assistant/areaRegistry';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';

const AREA = AREAS.sessions;
const MODEL_ERROR = { type: 'error', code: 'model_error' };

function respond(text: string) {
  return toAssistantResponse({ text, toolCalls: [] }, AREA);
}

describe('toAssistantResponse', () => {
  it('turns a JSON reply into a final response', () => {
    expect(respond(' {"type":"answer","text":"You charged twice."} ')).toEqual({
      type: 'final',
      reply: { type: 'answer', text: 'You charged twice.' }
    });
  });

  it('reads JSON wrapped in a code fence', () => {
    expect(respond('```json\n{"type":"question","text":"How many kWh?"}\n```')).toEqual({
      type: 'final',
      reply: { type: 'question', text: 'How many kWh?' }
    });
  });

  it('treats a null session field as left out and keeps a null proposal text', () => {
    const reply = {
      type: 'proposal',
      text: null,
      proposeSession: { type: 'add', session: { energyKwh: 30, notes: null, cost: 12 } }
    };

    expect(respond(JSON.stringify(reply))).toEqual({
      type: 'final',
      reply: { ...reply, proposeSession: { type: 'add', session: { energyKwh: 30 } } }
    });
  });

  it('returns a model error for prose, a wrong type, a bad session field or a tool call', () => {
    const proposal = (session: unknown) =>
      JSON.stringify({ type: 'proposal', text: null, proposeSession: { type: 'add', session } });

    expect(respond('How many kWh?')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"reply","text":"Hi"}')).toEqual(MODEL_ERROR);
    expect(respond('{"type":"answer","text":""}')).toEqual(MODEL_ERROR);
    expect(respond(proposal({ chargedAt: 'yesterday' }))).toEqual(MODEL_ERROR);
    expect(
      toAssistantResponse(
        { text: '', toolCalls: [{ name: 'findSessions', rawArgs: '{}' }] },
        AREA
      )
    ).toEqual(MODEL_ERROR);
  });
});
