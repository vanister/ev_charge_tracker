import type { Env } from '../worker-types';

export type AssistantConfig = {
  model: string;
  maxOutputTokens: number;
  maxRequestBytes: number;
  // Sends the final reply's JSON schema as response_format. The Worker validates the reply either
  // way, so this can be turned off if the model or Workers AI mishandles response_format
  structuredOutput: boolean;
};

const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_MAX_OUTPUT_TOKENS = 512;
// A request at the schema's own limits (16 history turns, 50 vehicles, 50 locations and 30 sessions) is about
// 62 KB of ASCII; the extra room covers typical multi-byte names and notes, though not every turn full of CJK text
const DEFAULT_MAX_REQUEST_BYTES = 96 * 1024;

export function readAssistantConfig(env: Env): AssistantConfig {
  const assistantConfig: AssistantConfig = {
    model: env.ASSISTANT_MODEL || DEFAULT_MODEL,
    maxOutputTokens: readPositiveInteger(
      env.ASSISTANT_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS
    ),
    maxRequestBytes: readPositiveInteger(
      env.ASSISTANT_MAX_REQUEST_BYTES,
      DEFAULT_MAX_REQUEST_BYTES
    ),
    structuredOutput: env.ASSISTANT_STRUCTURED_OUTPUT !== 'false'
  };

  return assistantConfig;
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Math.floor(+(value || 0));

  return parsed > 0 ? parsed : fallback;
}
