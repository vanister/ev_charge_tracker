import type { Env } from '../worker-types';

export type AssistantConfig = {
  model: string;
  maxOutputTokens: number;
  maxRequestBytes: number;
};

// Describes the prompt in the code, so it versions with the code instead of the deployment
export const PROMPT_VERSION = '3';

const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_MAX_OUTPUT_TOKENS = 512;
// Fits a request at the schema's own limits: full history, 50 vehicles, 50 locations and 30 sessions
const DEFAULT_MAX_REQUEST_BYTES = 64 * 1024;

export function readAssistantConfig(env: Env): AssistantConfig {
  return {
    model: env.ASSISTANT_MODEL || DEFAULT_MODEL,
    maxOutputTokens: readPositiveInteger(
      env.ASSISTANT_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS
    ),
    maxRequestBytes: readPositiveInteger(env.ASSISTANT_MAX_REQUEST_BYTES, DEFAULT_MAX_REQUEST_BYTES)
  };
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Math.floor(+(value || 0));

  return parsed > 0 ? parsed : fallback;
}
