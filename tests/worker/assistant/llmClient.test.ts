import { describe, expect, it } from 'vitest';
import {
  classifyAiError,
  createWorkersAiClient,
  parseWorkersAiResponse
} from '../../../worker/assistant/llmClient';
import type { LlmInput } from '../../../worker/assistant/llm-types';

const INPUT: LlmInput = { messages: [{ role: 'user', content: 'hi' }], tools: [], maxTokens: 10 };

describe('parseWorkersAiResponse', () => {
  it('reads the documented response and tool_calls shape', () => {
    const raw = {
      response: 'Logging it.',
      tool_calls: [{ name: 'proposeSession', arguments: { action: 'create' } }]
    };

    expect(parseWorkersAiResponse(raw)).toEqual({
      text: 'Logging it.',
      toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"create"}' }]
    });
  });

  it('turns a response already parsed from structured output back into JSON text', () => {
    const raw = { response: { type: 'answer', text: 'Hi' } };

    expect(parseWorkersAiResponse(raw)?.text).toBe('{"type":"answer","text":"Hi"}');
  });

  it('reads the OpenAI style choices shape with string arguments', () => {
    const raw = {
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              {
                id: 'c1',
                type: 'function',
                function: { name: 'proposeSession', arguments: '{"a":1}' }
              }
            ]
          }
        }
      ]
    };

    expect(parseWorkersAiResponse(raw)).toEqual({
      text: '',
      toolCalls: [{ name: 'proposeSession', rawArgs: '{"a":1}' }]
    });
  });

  it('reads token and neuron usage when the response reports it', () => {
    const raw = {
      choices: [{ message: { content: 'Hi' } }],
      usage: { prompt_tokens: 28, completion_tokens: 4, total_tokens: 32, neurons: 0.36 }
    };

    expect(parseWorkersAiResponse(raw)?.usage).toEqual({
      inputTokens: 28,
      outputTokens: 4,
      neurons: 0.36
    });
  });

  it('drops a malformed usage block and keeps the rest of the response', () => {
    const raw = { response: 'Hi', usage: { prompt_tokens: 'many' } };

    expect(parseWorkersAiResponse(raw)).toEqual({ text: 'Hi', toolCalls: [], usage: undefined });
  });

  it('drops tool calls without a name and returns undefined for unknown shapes', () => {
    expect(parseWorkersAiResponse({ response: 'hi', tool_calls: [{ arguments: '{}' }] })).toEqual({
      text: 'hi',
      toolCalls: []
    });
    expect(parseWorkersAiResponse({ response: 42 })).toBeUndefined();
  });
});

describe('classifyAiError', () => {
  it('maps the documented codes', () => {
    expect(classifyAiError(new Error('3036: You have used up your daily free allocation'))).toBe(
      'quota'
    );
    expect(classifyAiError(new Error('3040: Capacity temporarily exceeded'))).toBe('capacity');
    expect(classifyAiError(new Error('boom'))).toBe('model');
  });
});

describe('createWorkersAiClient', () => {
  it('sends the input without streaming and with thinking off', async () => {
    let sent: { model?: string; inputs?: Record<string, unknown> } = {};
    const ai = {
      run: async (model: string, inputs: Record<string, unknown>) => {
        sent = { model, inputs };
        return { response: 'ok' };
      }
    } as unknown as Ai;

    const result = await createWorkersAiClient(ai, 'model-x').run(INPUT);

    expect(result).toEqual({ success: true, data: { text: 'ok', toolCalls: [] } });
    expect(sent.model).toBe('model-x');
    expect(sent.inputs).toMatchObject({
      max_tokens: 10,
      chat_template_kwargs: { enable_thinking: false }
    });
    expect(sent.inputs).not.toHaveProperty('stream');
    expect(sent.inputs).not.toHaveProperty('tools');
    expect(sent.inputs).not.toHaveProperty('response_format');
  });

  it('sends tools and the response schema as response_format when they are set', async () => {
    let sent: Record<string, unknown> = {};
    const ai = {
      run: async (_model: string, inputs: Record<string, unknown>) => {
        sent = inputs;
        return { response: 'ok' };
      }
    } as unknown as Ai;
    const responseSchema = { type: 'object' };
    const tools = [{ name: 'findSessions', description: 'Find sessions', parameters: {} }];

    await createWorkersAiClient(ai, 'model-x').run({ ...INPUT, tools, responseSchema });

    expect(sent.tools).toEqual(tools);
    expect(sent.response_format).toEqual({ type: 'json_schema', json_schema: responseSchema });
  });

  it('maps a thrown quota error and an unreadable response', async () => {
    const throwing = {
      run: async () => {
        throw new Error('3036: daily free allocation used up');
      }
    } as unknown as Ai;
    const unreadable = { run: async () => 'not an object' } as unknown as Ai;

    expect(await createWorkersAiClient(throwing, 'm').run(INPUT)).toMatchObject({
      success: false,
      error: 'quota'
    });
    expect(await createWorkersAiClient(unreadable, 'm').run(INPUT)).toMatchObject({
      success: false,
      error: 'model'
    });
  });
});
