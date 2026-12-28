import type { Env } from '../worker-types';

export type AssistantConfig = {
  model: string;
  maxOutputTokens: number;
  maxRequestBytes: number;
};

const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_MAX_OUTPUT_TOKENS = 512;
// A request at the schema's own limits (12 history turns, 50 vehicles, 50 locations, 30 sessions
// and 100 found sessions) fits in ASCII; the extra room covers typical multi-byte names and notes,
// though not every turn and note full of CJK text
const DEFAULT_MAX_REQUEST_BYTES = 128 * 1024;

export function readAssistantConfig(env: Env): AssistantConfig {
  const assistantConfig: AssistantConfig = {
    model: env.ASSISTANT_MODEL || DEFAULT_MODEL,
    maxOutputTokens: readPositiveInteger(
      env.ASSISTANT_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS
    ),
    maxRequestBytes: readPositiveInteger(env.ASSISTANT_MAX_REQUEST_BYTES, DEFAULT_MAX_REQUEST_BYTES)
  };

  return assistantConfig;
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Math.floor(+(value || 0));

  return parsed > 0 ? parsed : fallback;
}
