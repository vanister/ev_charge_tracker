import { handleAssistantRequest } from './assistant/assistantEndpoint';
import { MODEL_NAME } from './assistant/assistantLimits';
import { createWorkersAiClient } from './assistant/modelClient';

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/assistant') {
      return handleAssistantRequest(request, env, {
        model: createWorkersAiClient(env.AI, MODEL_NAME)
      });
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not found' }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
