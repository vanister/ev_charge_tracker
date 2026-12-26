import type { ErrorCode } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AgentDefinition } from './agent-types';
import { parseJson } from './jsonUtils';
import type { LlmOutput, LlmToolCall } from './llm-types';
import {
  FIND_SESSIONS_TOOL_NAME,
  PROPOSE_SESSION_TOOL_NAME,
  RESPOND_TOOL_NAME
} from './tools/sessionTools';

// The client shows its own text for each code
export function createErrorResponse(code: ErrorCode): AssistantResponse {
  const errorResponse: AssistantResponse = { type: 'error', code };

  return errorResponse;
}

// The model must reply with exactly one tool call whose args the agent's schema accepts, so prose
// or a malformed proposal never reaches the app. Text next to the call is ignored
export function toAssistantResponse(output: LlmOutput, agent: AgentDefinition): AssistantResponse {
  const [call, ...otherCalls] = output.toolCalls;

  if (!call || otherCalls.length) {
    return createErrorResponse('model_error');
  }

  const parsed = agent.outputSchema.safeParse(dropEmptySessionFields(toReply(call)));

  if (!parsed.success) {
    return createErrorResponse('model_error');
  }

  const assistantResponse: AssistantResponse = { type: 'final', reply: parsed.data };

  return assistantResponse;
}

// Undefined for bad JSON or an unknown tool, which the agent's schema then rejects
function toReply({ name, rawArgs }: LlmToolCall): unknown {
  const args = parseJson(rawArgs);

  if (!args.success) {
    return undefined;
  }

  if (name === PROPOSE_SESSION_TOOL_NAME) {
    return { type: 'proposal', text: null, proposeSession: args.data };
  }

  if (name === FIND_SESSIONS_TOOL_NAME) {
    // Args that are not an object stay as they are, so the schema rejects them
    const findSessions = isRecord(args.data) ? dropEmptyFields(args.data) : args.data;

    return { type: 'lookup', findSessions };
  }

  const reply = name === RESPOND_TOOL_NAME ? args.data : undefined;

  return reply;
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

// No session or lookup field means anything as an empty string, while 0 is a real rate or price
function dropEmptyFields(value: Record<string, unknown>): Record<string, unknown> {
  const withoutEmpty = Object.fromEntries(
    Object.entries(dropNulls(value)).filter(([, field]) => field !== '')
  );

  return withoutEmpty;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
