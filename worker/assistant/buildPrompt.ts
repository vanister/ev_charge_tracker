import type { AssistantRequest, Turn } from '../../shared/assistant-types';
import { AREAS } from './areaRegistry';
import type { LlmMessage } from './llm-types';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };
const JSON_ESCAPES: Record<string, string> = { '<': '\\u003c', '>': '\\u003e' };

// The context rides in the newest user turn only, so the system prompt
// never changes and older turns carry no stale data.
// History is used as sent, since the schema caps it and trimming here
// could cut a card's tool call from its result
export function buildPrompt(request: AssistantRequest): LlmMessage[] {
  const escapedContext = escapeForPrompt(JSON.stringify(request.context));
  const escapedMessage = escapeForPrompt(request.message);

  return [
    { role: 'system', content: AREAS[request.area].prompt.text },
    ...request.history.map(toLlmMessage),
    {
      role: 'user',
      content: `<context>${escapedContext}</context>\nuser message: ${escapedMessage}`
    }
  ];
}

// Angle brackets are enough to stop a tag being forged.
// Ampersands stay as typed so names like R&D survive the round trip
export function escapeForPrompt(text: string): string {
  return text.replace(/[<>]/g, (char) => ENTITIES[char]);
}

// Assistant and tool turns are escaped too, since cards and their outcomes carry names and notes
// from user data
function toLlmMessage(turn: Turn): LlmMessage {
  if (turn.role === 'tool') {
    return { role: 'tool', tool_call_id: turn.toolCallId, content: escapeForPrompt(turn.text) };
  }

  if ('call' in turn) {
    return {
      role: 'assistant',
      content: '',
      tool_calls: [
        {
          id: turn.toolCallId,
          type: 'function',
          function: { name: turn.call.tool, arguments: toPromptSafeJson(turn.call.args) }
        }
      ]
    };
  }

  return { role: turn.role, content: escapeForPrompt(turn.text) };
}

// Entities would be copied back into notes on a revision, while JSON unicode escapes keep the
// brackets out of the prompt and still parse back to the same text
function toPromptSafeJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>]/g, (char) => JSON_ESCAPES[char]);
}
