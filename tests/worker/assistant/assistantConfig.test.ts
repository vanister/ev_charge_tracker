import { describe, expect, it } from 'vitest';
import { readAssistantConfig } from '../../../worker/assistant/assistantConfig';
import type { Env } from '../../../worker/worker-types';

function env(vars: Partial<Env>): Env {
  return vars as Env;
}

describe('readAssistantConfig', () => {
  it('falls back to defaults when the optional vars are missing or invalid', () => {
    const defaults = readAssistantConfig(env({}));

    expect(defaults.model).toBe('@cf/google/gemma-4-26b-a4b-it');
    expect(defaults.maxOutputTokens).toBe(512);
    expect(defaults.structuredOutput).toBe(true);
    expect(readAssistantConfig(env({ ASSISTANT_MAX_OUTPUT_TOKENS: 'lots' })).maxOutputTokens).toBe(
      512
    );
    expect(readAssistantConfig(env({ ASSISTANT_MAX_OUTPUT_TOKENS: '-5' })).maxOutputTokens).toBe(
      512
    );
  });

  it('uses the vars when they are set', () => {
    const config = readAssistantConfig(
      env({
        ASSISTANT_MODEL: 'other',
        ASSISTANT_MAX_OUTPUT_TOKENS: '256',
        ASSISTANT_MAX_REQUEST_BYTES: '1000',
        ASSISTANT_STRUCTURED_OUTPUT: 'false'
      })
    );

    expect(config).toEqual({
      model: 'other',
      maxOutputTokens: 256,
      maxRequestBytes: 1000,
      structuredOutput: false
    });
  });
});
