import { describe, expect, it } from 'vitest';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';
import { getToolsForArea } from '../../../worker/tools/toolRegistry';

const TOOLS = getToolsForArea('sessions');

describe('toAssistantResponse', () => {
  it('turns plain text into a reply', () => {
    expect(toAssistantResponse({ text: ' How many kWh? ', toolCalls: [] }, TOOLS)).toEqual({
      type: 'reply',
      text: 'How many kWh?'
    });
  });

  it('turns a valid tool call into a proposal and ignores any extra calls', () => {
    const output = {
      text: 'Logging it.',
      toolCalls: [
        { name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30}' },
        { name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":99}' }
      ]
    };

    expect(toAssistantResponse(output, TOOLS)).toEqual({
      type: 'proposal',
      area: 'sessions',
      tool: 'proposeSession',
      args: { action: 'create', energyKwh: 30 }
    });
  });

  it('returns a model error for empty output, an unknown tool or unusable arguments', () => {
    const outputs = [
      { text: '  ', toolCalls: [] },
      { text: '', toolCalls: [{ name: 'deleteEverything', rawArgs: '{}' }] },
      { text: '', toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"nope"}' }] }
    ];

    outputs.forEach((output) => {
      expect(toAssistantResponse(output, TOOLS)).toMatchObject({
        type: 'error',
        code: 'model_error'
      });
    });
  });
});
