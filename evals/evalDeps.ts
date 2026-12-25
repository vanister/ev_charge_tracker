import { getPlatformProxy } from 'wrangler';
import { readAssistantConfig } from '../worker/assistant/assistantConfig';
import { createWorkersAiClient } from '../worker/assistant/llmClient';
import type { AssistantDeps } from '../worker/assistant/run-assistant-types';
import type { Env } from '../worker/worker-types';
import { createRestAi } from './restAi';

// dispose closes the Wrangler proxy, which also holds the remote model connection when there is one
export type EvalDeps = AssistantDeps & { dispose: () => Promise<void> };

// Remote bindings give the real Workers AI model, built the same way the Worker builds it.
// EVAL_REST=1 calls it over the REST API instead, so no Wrangler login is needed
export async function createEvalDeps(): Promise<EvalDeps> {
  const useRest = process.env.EVAL_REST === '1';
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

  if (useRest && !accountId) {
    throw new Error('EVAL_REST=1 needs CLOUDFLARE_ACCOUNT_ID');
  }

  // The proxy still supplies the vars, without opening a remote session when REST does the calls
  const { env, dispose } = await getPlatformProxy<Env>({ remoteBindings: !useRest });
  const config = readAssistantConfig(env);
  const ai = useRest ? createRestAi(accountId!, process.env.CLOUDFLARE_API_TOKEN) : env.AI;
  const llm = createWorkersAiClient(ai, config.model);

  const evalDeps: EvalDeps = { llm, config, dispose };

  return evalDeps;
}
