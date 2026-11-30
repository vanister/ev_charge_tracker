import { readAssistantConfig } from './assistant/assistantConfig';
import { handleAssistantRequest } from './assistant/assistantEndpoint';
import { createWorkersAiClient } from './assistant/modelClient';
import type { Env } from './worker-types';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/assistant') {
      const model = createWorkersAiClient(env.AI, readAssistantConfig(env).model);

      return handleAssistantRequest(request, env, { model });
    }

    if (pathname.startsWith('/api/')) {
      return Response.json(
        { error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return env.ASSETS.fetch(request);
  }
};
