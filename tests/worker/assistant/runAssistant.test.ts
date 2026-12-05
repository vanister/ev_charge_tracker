import { describe, expect, it } from 'vitest';
import type { AssistantRequest } from '../../../shared/assistant-types';
import { readAssistantConfig } from '../../../worker/assistant/assistantConfig';
import type { LlmInput, LlmResult } from '../../../worker/assistant/llm-types';
import { SESSIONS_PROMPT } from '../../../worker/assistant/prompts/sessions';
import { runAssistant } from '../../../worker/assistant/runAssistant';
import type { Env } from '../../../worker/worker-types';

const REQUEST: AssistantRequest = {
  area: 'sessions',
  message: 'add 30 kWh',
  history: [],
  context: {
    now: '2026-11-28T09:30',
    timeZone: 'UTC',
    vehicles: [],
    locations: [],
    sessions: [],
    hasMoreSessions: false
  }
};

const CONFIG = readAssistantConfig({} as Env);

function runWith(result: LlmResult, onInput?: (input: LlmInput) => void) {
  const llm = {
    run: async (input: LlmInput) => {
      onInput?.(input);
      return result;
    }
  };

  return runAssistant(REQUEST, { llm, config: CONFIG });
}

describe('runAssistant', () => {
  it('runs the area prompt and tools and returns the tool call with its usage', async () => {
    let sent: LlmInput | undefined;
    const usage = { inputTokens: 2000, outputTokens: 40, neurons: 19.3 };
    const run = await runWith(
      {
        success: true,
        data: {
          text: '',
          toolCalls: [{ name: 'proposeSession', rawArgs: '{"action":"create","energyKwh":30}' }],
          usage
        }
      },
      (input) => (sent = input)
    );

    expect(run).toEqual({
      area: 'sessions',
      promptVersion: SESSIONS_PROMPT.version,
      response: {
        type: 'tool_call',
        call: { tool: 'proposeSession', args: { action: 'create', energyKwh: 30 } }
      },
      usage
    });
    expect(sent?.messages[0]).toEqual({ role: 'system', content: SESSIONS_PROMPT.text });
    expect(sent?.tools.map((tool) => tool.name)).toEqual(['proposeSession']);
    expect(sent?.maxTokens).toBe(CONFIG.maxOutputTokens);
  });

  it('maps each LLM error kind to its error code with no usage', async () => {
    const runs = await Promise.all(
      (['quota', 'capacity', 'model'] as const).map((error) => runWith({ success: false, error }))
    );

    expect(runs.map((run) => run.response)).toEqual([
      { type: 'error', code: 'quota_exhausted' },
      { type: 'error', code: 'unavailable' },
      { type: 'error', code: 'model_error' }
    ]);
    expect(runs.every((run) => !run.usage)).toBe(true);
  });
});
