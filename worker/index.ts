import { readAssistantConfig } from './assistant/assistantConfig';
import { handleAssistantRequest } from './assistant/assistantEndpoint';
import { createWorkersAiClient } from './assistant/llmClient';
import type { Env } from './worker-types';

// The Worker's entry point, not the PWA's. The app's files and page navigations are served from
// assets without running it; only /api/* (run_worker_first) and non-navigation requests that match
// no asset reach this handler
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/assistant') {
      const config = readAssistantConfig(env);
      const llm = createWorkersAiClient(env.AI, config.model);

      return handleAssistantRequest(request, env, { llm, config });
    }

    if (pathname.startsWith('/api/')) {
      return Response.json(
        { error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Lets assets answer a non-navigation request that matched no file
    const assetResponse = env.ASSETS.fetch(request);

    return assetResponse;
  }
};
