import type { SessionResponse } from '../../shared/assistant-tools';
import type { AssistantRequest, ProposalOutcome, Turn } from '../../shared/assistant-types';
import { AGENTS } from './agentRegistry';
import type { LlmMessage, LlmMessageToolCall } from './llm-types';
import { PROPOSE_SESSION_TOOL_NAME, RESPOND_TOOL_NAME } from './tools/sessionTools';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };
const OUTCOME_RESULTS: Record<ProposalOutcome, string> = {
  approved: 'The user approved it and it is saved.',
  discarded: 'The user discarded it.'
};
const JSON_ESCAPES: Record<string, string> = { '<': '\\u003c', '>': '\\u003e' };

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
    }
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
  const call: LlmMessage = {
    role: 'assistant',
    content: '',
    tool_calls: [{ id: callId, type: 'function', function: toFunctionCall(turn.reply) }]
  };

  if (!turn.outcome) {
    return [call];
  }

  const callWithResult: LlmMessage[] = [
    call,
    { role: 'tool', content: OUTCOME_RESULTS[turn.outcome], tool_call_id: callId }
  ];

  return callWithResult;
}

function toFunctionCall(reply: SessionResponse): LlmMessageToolCall['function'] {
  if (reply.type === 'proposal') {
    return { name: PROPOSE_SESSION_TOOL_NAME, arguments: toPromptSafeJson(reply.proposeSession) };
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
