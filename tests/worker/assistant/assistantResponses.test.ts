import { describe, expect, it } from 'vitest';
import { toAssistantResponse } from '../../../worker/assistant/assistantResponses';
import { DASHBOARD_TOOLS } from '../../../worker/assistant/tools/dashboardTools';
import { SESSION_TOOLS } from '../../../worker/assistant/tools/sessionTools';

const TOOLS = SESSION_TOOLS;

describe('toAssistantResponse', () => {
  it('turns plain text into a reply', () => {
    expect(toAssistantResponse({ text: ' How many kWh? ', toolCalls: [] }, TOOLS)).toEqual({
      type: 'reply',
      text: 'How many kWh?'
    });
  });

  it('turns a valid tool call into a tool_call response and ignores any extra calls', () => {
    const output = {
      text: 'Logging it.',
      toolCalls: [
        { name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30}' },
        { name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":99}' }
      ]
    };

    expect(toAssistantResponse(output, TOOLS)).toEqual({
      type: 'tool_call',
      call: { tool: 'proposeSession', args: { action: 'create', energyKwh: 30 } }
    });
  });

  it('drops fields the model invents', () => {
    const output = {
      text: '',
      toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"create","cost":12}' }]
    };

    expect(toAssistantResponse(output, TOOLS)).toEqual({
      type: 'tool_call',
      call: { tool: 'proposeSession', args: { action: 'create' } }
    });
  });

  it('treats a null field as left out', () => {
    const output = {
      text: '',
      toolCalls: [
        { name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30,"notes":null}' }
      ]
    };

    expect(toAssistantResponse(output, TOOLS)).toEqual({
      type: 'tool_call',
      call: { tool: 'proposeSession', args: { action: 'create', energyKwh: 30 } }
    });
  });

  it('rejects a known tool that the area does not offer', () => {
    const output = {
      text: '',
      toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"create"}' }]
    };

    expect(toAssistantResponse(output, [])).toEqual({ type: 'error', code: 'model_error' });
  });

  it('turns an askStats call into a tool_call response for the dashboard tools', () => {
    const output = {
      text: '',
      toolCalls: [{ name: 'askStats', rawArgs: '{"metrics":["totalCost"],"groupBy":"location"}' }]
    };

    expect(toAssistantResponse(output, DASHBOARD_TOOLS)).toEqual({
      type: 'tool_call',
      call: { tool: 'askStats', args: { metrics: ['totalCost'], groupBy: 'location' } }
    });
  });

  it('rejects an askStats call made to the sessions tools', () => {
    const output = {
      text: '',
      toolCalls: [{ name: 'askStats', rawArgs: '{"metrics":["totalCost"],"groupBy":"location"}' }]
    };

    expect(toAssistantResponse(output, SESSION_TOOLS)).toEqual({
      type: 'error',
      code: 'model_error'
    });
  });

  it('returns a model error for empty output, an unknown tool or unusable arguments', () => {
    const outputs = [
      { text: '  ', toolCalls: [] },
      { text: '', toolCalls: [{ name: 'deleteEverything', rawArgs: '{}' }] },
      { text: '', toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"nope"}' }] },
      {
        text: '',
        toolCalls: [
          { name: 'proposeSession', rawArgs: '{"action":"create","chargedAt":"yesterday"}' }
        ]
      },
      { text: '', toolCalls: [{ name: 'proposeSession', rawArgs: '{not json' }] }
    ];

    outputs.forEach((output) => {
      expect(toAssistantResponse(output, TOOLS)).toMatchObject({
        type: 'error',
        code: 'model_error'
      });
    });
  });
});
