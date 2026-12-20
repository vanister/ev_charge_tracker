// Bindings and vars from wrangler.jsonc. The optional vars override defaults in assistantConfig.ts
export type Env = {
  ASSETS: Fetcher;
  AI: Ai;
  ASSISTANT_RATE_LIMIT: RateLimit;
  ASSISTANT_ENABLED?: string;
  ASSISTANT_MODEL?: string;
  ASSISTANT_MAX_OUTPUT_TOKENS?: string;
  ASSISTANT_MAX_REQUEST_BYTES?: string;
  ASSISTANT_STRUCTURED_OUTPUT?: string;
};
