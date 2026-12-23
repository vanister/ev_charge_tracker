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
    dayOfWeek: 'Saturday',
    defaults: {},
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
  it('runs the area prompt and tools and returns the reply with its usage', async () => {
    let sent: LlmInput | undefined;
    const usage = { inputTokens: 2000, outputTokens: 40, neurons: 19.3 };
    const reply = { type: 'answer', text: 'You have no sessions yet.' } as const;
    const toolCalls = [{ name: 'respond', rawArgs: JSON.stringify(reply) }];
    const run = await runWith(
      {
        success: true,
        data: { text: '', toolCalls, usage }
      },
      (input) => (sent = input)
    );

    expect(run).toEqual({
      area: 'sessions',
      promptVersion: SESSIONS_PROMPT.version,
      response: { type: 'final', reply },
      toolCalls,
      usage
    });
    expect(sent?.messages[0]).toEqual({ role: 'system', content: SESSIONS_PROMPT.text });
    // Gemma asks for optional fields instead of leaving them out unless they are nullable too
    expect(sent?.tools).toMatchObject([
      { name: 'respond' },
      {
        name: 'proposeSession',
        parameters: {
          properties: { session: { properties: { locationId: { nullable: true } } } }
        }
      },
      { name: 'findSessions', parameters: { properties: { range: { nullable: true } } } }
    ]);
    // Gemma's chat template drops unions, so the model would not see those fields' types
    expect(JSON.stringify(sent?.tools)).not.toMatch(/anyOf|oneOf/);
    // Workers AI rejects exclusiveMinimum: true, which zod writes for positive() by default
    expect(JSON.stringify(sent?.tools)).toContain('"exclusiveMinimum":0');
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
