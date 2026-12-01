import type { AssistantArea, AssistantResponse } from '../../shared/assistant-types';
import { assistantRequestSchema, type ErrorCode } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';
import { assistantGate } from '../gate/assistantGate';
import type { Env } from '../worker-types';
import { AREAS } from './areaRegistry';
import type { AssistantConfig } from './assistantConfig';
import { createErrorResponse, toAssistantResponse } from './assistantResponses';
import { buildPrompt } from './buildPrompt';
import { parseJson } from './jsonUtils';
import type { LlmClient, LlmErrorKind } from './llm-types';
import { toLlmTools } from './llmClient';

const RESPONSE_HEADERS = { 'Cache-Control': 'no-store' };

const LLM_ERROR_CODES: Record<LlmErrorKind, ErrorCode> = {
  quota: 'quota_exhausted',
  capacity: 'unavailable',
  model: 'model_error'
};

// The config is read once by the caller and shared with the LLM client built from it
export type AssistantDeps = { llm: LlmClient; config: AssistantConfig };

type Handled = {
  response: AssistantResponse;
  // Missing when the request was refused before its area was known
  area?: AssistantArea;
  promptVersion?: number;
};

// Every outcome except a wrong method is a 200 with a typed body, so the client has one shape to
// handle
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

  return Response.json(handled.response, { headers: RESPONSE_HEADERS });
}

async function handleRequest(request: Request, env: Env, deps: AssistantDeps): Promise<Handled> {
  const { llm, config } = deps;
  const gate = await assistantGate(request, env);

  if (!gate.pass) {
    return { response: createErrorResponse(gate.code) };
  }

  const body = await readBodyWithLimit(request, config.maxRequestBytes);
  const json = body.success ? parseJson(body.data) : body;
  const parsed = json.success ? assistantRequestSchema.safeParse(json.data) : undefined;

  if (!parsed?.success) {
    return { response: createErrorResponse('invalid_request') };
  }

  const area = AREAS[parsed.data.area];
  const result = await llm.run({
    messages: buildPrompt(parsed.data),
    tools: toLlmTools(area.tools),
    maxTokens: config.maxOutputTokens
  });

  return {
    area: parsed.data.area,
    promptVersion: area.prompt.version,
    response: result.success
      ? toAssistantResponse(result.data, area.tools)
      : createErrorResponse(LLM_ERROR_CODES[result.error])
  };
}

// Only the outcome and versions are logged, never message text, history, context or tool arguments
function logRequest(handled: Handled, model: string): void {
  const { response } = handled;

  console.log(
    JSON.stringify({
      area: handled.area ?? 'unknown',
      outcome: response.type === 'error' ? response.code : response.type,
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

  return success(new TextDecoder().decode(await new Blob(chunks).arrayBuffer()));
}
