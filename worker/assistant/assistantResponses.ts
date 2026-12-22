import type { ErrorCode } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AgentDefinition } from './agent-types';
import { parseJson } from './jsonUtils';
import type { LlmOutput } from './llm-types';
import { RESPOND_TOOL_NAME } from './tools/sessionTools';

// The client shows its own text for each code
export function createErrorResponse(code: ErrorCode): AssistantResponse {
  const errorResponse: AssistantResponse = { type: 'error', code };

  return errorResponse;
}

// The model must reply with exactly one respond call whose args the agent's schema accepts, so prose
// or a malformed proposal never reaches the app. Text next to the call is ignored
export function toAssistantResponse(output: LlmOutput, agent: AgentDefinition): AssistantResponse {
  const [call, ...otherCalls] = output.toolCalls;

  if (call?.name !== RESPOND_TOOL_NAME || otherCalls.length) {
    return createErrorResponse('model_error');
  }

  const json = parseJson(call.rawArgs);
  const parsed = json.success
    ? agent.outputSchema.safeParse(dropEmptySessionFields(fixNullText(json.data)))
    : undefined;

  if (!parsed?.success) {
    return createErrorResponse('model_error');
  }

  const assistantResponse: AssistantResponse = { type: 'final', reply: parsed.data };

  return assistantResponse;
}

// Gemma often writes a proposal's null text as the string "null", which the card would show
function fixNullText(reply: unknown): unknown {
  if (!isRecord(reply) || reply.text !== 'null') {
    return reply;
  }

  const fixed: unknown = { ...reply, text: null };

  return fixed;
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
