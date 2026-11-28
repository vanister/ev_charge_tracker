import type { AssistantArea, AssistantEvent, ErrorCode } from '../../shared/assistant-contracts';
import { assistantRequestSchema } from '../../shared/assistant-tools';
import type { Result } from '../../src/types/shared-types';
import { failure, success } from '../../src/utilities/resultUtils';
import { assistantGate } from '../gate/assistantGate';
import { getToolsForArea, toModelTools } from '../tools/toolRegistry';
import {
  MAX_OUTPUT_TOKENS,
  MAX_REQUEST_BYTES,
  MODEL_NAME,
  PROMPT_VERSION,
  TOOLS_VERSION
} from './assistantLimits';
import { buildPrompt } from './buildPrompt';
import { createErrorEvent } from './errorEvents';
import { parseJson } from './jsonUtils';
import type { ModelClient } from './modelClient';
import { normalizeStream } from './normalizeStream';

type AssistantDeps = { model: ModelClient };

type LogStats = { proposals: number; toolCalls: number; outcome: string };

const NDJSON_HEADERS = {
  'Content-Type': 'application/x-ndjson',
  'Cache-Control': 'no-store'
};

const encoder = new TextEncoder();

function isTerminalEvent(event: AssistantEvent): boolean {
  return event.type === 'done' || event.type === 'error' || event.type === 'tool_call';
}

function updateStats(stats: LogStats, event: AssistantEvent): LogStats {
  switch (event.type) {
    case 'proposal':
      return { ...stats, proposals: stats.proposals + 1 };
    case 'tool_call':
      return { ...stats, toolCalls: stats.toolCalls + 1, outcome: 'tool_call' };
    case 'error':
      return { ...stats, outcome: event.code };
    case 'done':
      return { ...stats, outcome: 'ok' };
    default:
      return stats;
  }
}

// Only counts and versions are logged, never message text, history, context or tool arguments
function logRequest(area: AssistantArea | 'unknown', stats: LogStats): void {
  console.log(
    JSON.stringify({
      area,
      outcome: stats.outcome,
      proposals: stats.proposals,
      toolCalls: stats.toolCalls,
      promptVersion: PROMPT_VERSION,
      toolsVersion: TOOLS_VERSION,
      model: MODEL_NAME
    })
  );
}

function eventsToResponse(
  events: AsyncGenerator<AssistantEvent>,
  area: AssistantArea | 'unknown'
): Response {
  let stats: LogStats = { proposals: 0, toolCalls: 0, outcome: 'ended' };
  let isLogged = false;

  const finish = (): void => {
    if (isLogged) {
      return;
    }

    isLogged = true;
    logRequest(area, stats);
  };

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();

        if (next.done) {
          finish();
          controller.close();
          return;
        }

        stats = updateStats(stats, next.value);
        controller.enqueue(encoder.encode(`${JSON.stringify(next.value)}\n`));

        if (isTerminalEvent(next.value)) {
          // The generator's own end is not needed once a terminal event is out
          await events.return(undefined);
          finish();
          controller.close();
        }
      } catch {
        stats = updateStats(stats, createErrorEvent('model_error'));
        controller.enqueue(encoder.encode(`${JSON.stringify(createErrorEvent('model_error'))}\n`));
        finish();
        controller.close();
      }
    },
    async cancel() {
      stats = { ...stats, outcome: 'cancelled' };
      await events.return(undefined);
      finish();
    }
  });

  return new Response(body, { status: 200, headers: NDJSON_HEADERS });
}

async function* singleEvent(event: AssistantEvent): AsyncGenerator<AssistantEvent> {
  yield event;
}

function errorResponse(code: ErrorCode, area: AssistantArea | 'unknown' = 'unknown'): Response {
  return eventsToResponse(singleEvent(createErrorEvent(code)), area);
}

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

  // Runs before the body is read so a refused request costs almost nothing
  const gate = await assistantGate(request, env);

  if (!gate.pass) {
    return errorResponse(gate.code);
  }

  const body = await readBodyWithLimit(request, MAX_REQUEST_BYTES);
  const json = body.success ? parseJson(body.data) : body;

  if (!json.success) {
    return errorResponse('invalid_request');
  }

  const parsed = assistantRequestSchema.safeParse(json.data);

  // A request needs either new user text or the result of a tool call
  if (!parsed.success || (!parsed.data.message && !parsed.data.toolResult)) {
    return errorResponse('invalid_request');
  }

  const tools = getToolsForArea(parsed.data.area);
  const chunks = deps.model.stream({
    messages: buildPrompt(parsed.data),
    tools: toModelTools(tools),
    maxTokens: MAX_OUTPUT_TOKENS
  });

  return eventsToResponse(normalizeStream(chunks, tools), parsed.data.area);
}
