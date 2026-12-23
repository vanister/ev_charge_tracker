import type { AssistantArea, AssistantResponse } from '../../shared/assistant-types';
import { assistantRequestSchema } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';
import type { Env } from '../worker-types';
import { createErrorResponse } from './assistantResponses';
import { assistantGate } from './gate/assistantGate';
import { parseJson } from './jsonUtils';
import type { AssistantDeps } from './run-assistant-types';
import { runAssistant } from './runAssistant';

const RESPONSE_HEADERS = { 'Cache-Control': 'no-store' };

type Handled = {
  response: AssistantResponse;
  // Missing when the request was refused before its area was known
  area?: AssistantArea;
  promptVersion?: number;
};

// Every outcome except a wrong method is a 200 with a typed body, so the client has one shape
export async function handleAssistantRequest(
  request: Request,
  env: Env,
  deps: AssistantDeps
): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed' },
      { status: 405, headers: { Allow: 'POST' } }
    );
  }

  const handled = await handleRequest(request, env, deps);

  logRequest(handled, deps.config.model);

  const response = Response.json(handled.response, { headers: RESPONSE_HEADERS });

  return response;
}

async function handleRequest(request: Request, env: Env, deps: AssistantDeps): Promise<Handled> {
  const gate = await assistantGate(request, env);

  if (!gate.pass) {
    return { response: createErrorResponse(gate.code) };
  }

  const body = await readBodyWithLimit(request, deps.config.maxRequestBytes);
  const json = body.success ? parseJson(body.data) : body;
  const parsed = json.success ? assistantRequestSchema.safeParse(json.data) : undefined;

  if (!parsed?.success) {
    return { response: createErrorResponse('invalid_request') };
  }

  const { area, promptVersion, response } = await runAssistant(parsed.data, deps);

  // Only the logged fields are kept, so tool calls and usage can never reach the log
  const handled: Handled = { area, promptVersion, response };

  return handled;
}

// Only the outcome and versions are logged, never message text, history, context, reply fields
// or usage. A final reply logs its type, since answers, questions and proposals fail differently
function logRequest(handled: Handled, model: string): void {
  const { response } = handled;

  console.log(
    JSON.stringify({
      area: handled.area ?? 'unknown',
      outcome: response.type === 'error' ? response.code : response.reply.type,
      promptVersion: handled.promptVersion,
      model
    })
  );
}

// Reads the stream with a running count, since Content-Length can be missing or wrong
async function readBodyWithLimit(request: Request, maxBytes: number): Promise<Result<string>> {
  const declaredLength = +(request.headers.get('Content-Length') || 0);

  if (declaredLength > maxBytes) {
    return failure('Request body too large');
  }

  if (!request.body) {
    return failure('Request body is empty');
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    total += value.byteLength;

    if (total > maxBytes) {
      await reader.cancel();
      return failure('Request body too large');
    }

    chunks.push(value);
  }

  const body = success(new TextDecoder().decode(await new Blob(chunks).arrayBuffer()));

  return body;
}
