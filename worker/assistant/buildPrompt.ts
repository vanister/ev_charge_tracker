import type { SessionResponse } from '../../shared/assistant-tools';
import type { AssistantRequest, Lookup, ProposalOutcome, Turn } from '../../shared/assistant-types';
import { AGENTS } from './agentRegistry';
import type { LlmMessage, LlmMessageToolCall } from './llm-types';
import {
  FIND_SESSIONS_TOOL_NAME,
  PROPOSE_SESSION_TOOL_NAME,
  RESPOND_TOOL_NAME
} from './tools/sessionTools';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };
const OUTCOME_RESULTS: Record<ProposalOutcome, string> = {
  approved: 'The user approved it and it is saved.',
  discarded: 'The user discarded it.'
};
const JSON_ESCAPES: Record<string, string> = { '<': '\\u003c', '>': '\\u003e' };

const LOOKUP_CALL_ID = 'call-lookup';

// The context rides in the newest user turn only, so the system prompt
// never changes and older turns carry no stale data.
// History is used as sent, since the schema caps it
export function buildPrompt(request: AssistantRequest): LlmMessage[] {
  // todo - json is fine for now, but we could compact more with a different format
  // like csv or markdown lists
  const escapedContext = escapeForPrompt(JSON.stringify(request.context));
  const escapedMessage = escapeForPrompt(request.message);
  const conversation: LlmMessage[] = [
    ...request.history.flatMap(toLlmMessages),
    {
      role: 'user',
      content: `<context>${escapedContext}</context>\nuser message: ${escapedMessage}`
    },
    ...(request.lookup ? toLookupMessages(request.lookup) : [])
  ];

  const prompt: LlmMessage[] = [
    { role: 'system', content: AGENTS[request.area].prompt.text },
    ...conversation
  ];

  return prompt;
}

// Angle brackets are enough to stop a tag being forged.
// Ampersands stay as typed so names like R&D survive the round trip
export function escapeForPrompt(text: string): string {
  const escaped = text.replace(/[<>]/g, (char) => ENTITIES[char]);

  return escaped;
}

// An assistant turn is replayed as the tool call the model made. Replayed as text, the model
// copies it and answers in text instead of calling the tool.
// A card the user has not acted on gets no result, or the model may treat it as already saved.
// It is escaped too, since replies carry names and notes from user data
function toLlmMessages(turn: Turn, index: number): LlmMessage[] {
  if (turn.role === 'user') {
    return [{ role: 'user', content: escapeForPrompt(turn.text) }];
  }

  const callId = `call-${index}`;
  const call = toCallMessage(callId, toFunctionCall(turn.reply));

  if (!turn.outcome) {
    return [call];
  }

  const callWithResult: LlmMessage[] = [
    call,
    {
      role: 'tool',
      content: toToolResult(turn.reply, turn.outcome, turn.matched),
      tool_call_id: callId
    }
  ];

  return callWithResult;
}

// The model's lookup and what the app found, after the question it answers
function toLookupMessages({ findSessions, ...found }: Lookup): LlmMessage[] {
  const functionCall = {
    name: FIND_SESSIONS_TOOL_NAME,
    arguments: toPromptSafeJson(findSessions)
  };
  const lookupMessages: LlmMessage[] = [
    toCallMessage(LOOKUP_CALL_ID, functionCall),
    {
      role: 'tool',
      content: toPromptSafeJson(found),
      tool_call_id: LOOKUP_CALL_ID
    }
  ];

  return lookupMessages;
}

function toCallMessage(id: string, functionCall: LlmMessageToolCall['function']): LlmMessage {
  const callMessage: LlmMessage = {
    role: 'assistant',
    content: '',
    tool_calls: [{ id, type: 'function', function: functionCall }]
  };

  return callMessage;
}

// A replayed lookup keeps only how many sessions it found, so later messages stay small
function toToolResult(reply: SessionResponse, outcome: ProposalOutcome, matched = 0): string {
  if (reply.type === 'lookup' && outcome === 'approved') {
    return `The user approved it and it found ${matched} sessions, which are no longer shown.`;
  }

  // Without saying it never ran, the model claimed the discarded lookup found nothing
  if (reply.type === 'lookup') {
    return 'Not run. The user discarded it, so you looked nothing up. Tell them that, and give no result.';
  }

  const toolResult = OUTCOME_RESULTS[outcome];

  return toolResult;
}

function toFunctionCall(reply: SessionResponse): LlmMessageToolCall['function'] {
  if (reply.type === 'proposal') {
    return { name: PROPOSE_SESSION_TOOL_NAME, arguments: toPromptSafeJson(reply.proposeSession) };
  }

  if (reply.type === 'lookup') {
    return { name: FIND_SESSIONS_TOOL_NAME, arguments: toPromptSafeJson(reply.findSessions) };
  }

  const functionCall = { name: RESPOND_TOOL_NAME, arguments: toPromptSafeJson(reply) };

  return functionCall;
}

// Entities would be copied back into notes on a revision, while JSON unicode escapes keep the
// brackets out of the prompt and still parse back to the same text
function toPromptSafeJson(value: unknown): string {
  const promptSafeJson = JSON.stringify(value).replace(/[<>]/g, (char) => JSON_ESCAPES[char]);

  return promptSafeJson;
}
