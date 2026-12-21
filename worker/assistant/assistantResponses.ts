import type { ErrorCode } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AgentDefinition } from './agent-types';
import { parseJson } from './jsonUtils';
import type { LlmOutput } from './llm-types';

// Without structured output the model often wraps its JSON in a markdown code fence
const CODE_FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

// The client shows its own text for each code
export function createErrorResponse(code: ErrorCode): AssistantResponse {
  const errorResponse: AssistantResponse = { type: 'error', code };

  return errorResponse;
}

// Every model response must be a final reply the agent's schema accepts, so prose or a malformed
// proposal never reaches the app. No agent offers tools yet, so a tool call is a bad response too
export function toAssistantResponse(output: LlmOutput, agent: AgentDefinition): AssistantResponse {
  if (output.toolCalls.length) {
    return createErrorResponse('model_error');
  }

  const json = parseJson(stripCodeFence(output.text.trim()));
  const parsed = json.success
    ? agent.outputSchema.safeParse(dropEmptySessionFields(json.data))
    : undefined;

  if (!parsed?.success) {
    return createErrorResponse('model_error');
  }

  const assistantResponse: AssistantResponse = { type: 'final', reply: parsed.data };

  return assistantResponse;
}

function stripCodeFence(text: string): string {
  return text.match(CODE_FENCE)?.[1] ?? text;
}

// Models often send null for a session or a session field they mean to leave out, which an optional
// field would reject, and an empty string for a field such as notes. Only inside proposeSession,
// since a proposal's null text is a real value
function dropEmptySessionFields(reply: unknown): unknown {
  if (!isRecord(reply) || !isRecord(reply.proposeSession)) {
    return reply;
  }

  const proposeSession = dropNulls(reply.proposeSession);
  const { session } = proposeSession;

  if (!isRecord(session)) {
    return { ...reply, proposeSession };
  }

  const cleaned: unknown = {
    ...reply,
    proposeSession: { ...proposeSession, session: dropEmptyFields(session) }
  };

  return cleaned;
}

function dropNulls(value: Record<string, unknown>): Record<string, unknown> {
  // != null keeps 0, false and empty strings, which are real values
  const withoutNulls = Object.fromEntries(
    Object.entries(value).filter(([, field]) => field != null)
  );

  return withoutNulls;
}

// No session field means anything as an empty string, while 0 is a real rate or price
function dropEmptyFields(value: Record<string, unknown>): Record<string, unknown> {
  const withoutEmpty = Object.fromEntries(
    Object.entries(dropNulls(value)).filter(([, field]) => field !== '')
  );

  return withoutEmpty;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
