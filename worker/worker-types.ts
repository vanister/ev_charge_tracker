import type { ToolDefinition } from '../shared/assistant-tools';

// Bindings and vars from wrangler.jsonc. The optional vars override defaults in assistantConfig.ts
export type Env = {
  ASSETS: Fetcher;
  AI: Ai;
  ASSISTANT_RATE_LIMIT: RateLimit;
  ASSISTANT_ENABLED?: string;
  ASSISTANT_MODEL?: string;
  ASSISTANT_MAX_OUTPUT_TOKENS?: string;
  ASSISTANT_MAX_REQUEST_BYTES?: string;
};

// Bump the version whenever the prompt text or its area's tools change, so logs can tell them apart
export type AssistantPrompt = {
  version: number;
  text: string;
};

// Everything the Worker needs for one assistant area
export type AreaDefinition = {
  prompt: AssistantPrompt;
  tools: ToolDefinition[];
};
