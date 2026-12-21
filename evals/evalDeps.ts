import { getPlatformProxy } from 'wrangler';
import { readAssistantConfig } from '../worker/assistant/assistantConfig';
import { createWorkersAiClient } from '../worker/assistant/llmClient';
import type { AssistantDeps } from '../worker/assistant/run-assistant-types';
import type { Env } from '../worker/worker-types';

// Closes the Wrangler proxy that holds the remote model connection open
export type EvalDeps = AssistantDeps & { dispose: () => Promise<void> };

// Remote bindings give the real Workers AI model, built the same way the Worker builds it
export async function createEvalDeps(): Promise<EvalDeps> {
  const { env, dispose } = await getPlatformProxy<Env>();
  const config = readAssistantConfig(env);
  const llm = createWorkersAiClient(env.AI, config.model);

  const evalDeps: EvalDeps = { llm, config, dispose };

  return evalDeps;
}
