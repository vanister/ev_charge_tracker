import type { AssistantRequest, Turn } from '../../shared/assistant-types';
import { AGENTS } from './agentRegistry';
import type { LlmMessage } from './llm-types';
import { RESPOND_TOOL_NAME } from './tools/sessionTools';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };
const JSON_ESCAPES: Record<string, string> = { '<': '\\u003c', '>': '\\u003e' };

// The context rides in the newest user turn only, so the system prompt
// never changes and older turns carry no stale data.
// History is used as sent, since the schema caps it and trimming here
// could cut a card's reply from the note on what the user did with it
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
    ...joinUserTurns(conversation)
  ];

  return prompt;
}

// Angle brackets are enough to stop a tag being forged.
// Ampersands stay as typed so names like R&D survive the round trip
export function escapeForPrompt(text: string): string {
  const escaped = text.replace(/[<>]/g, (char) => ENTITIES[char]);

  return escaped;
}

// An assistant turn is replayed as the respond call the model made. Replayed as text, the model
// copies it and answers in text instead of calling the tool.
// It is escaped too, since replies carry names and notes from user data
function toLlmMessages(turn: Turn, index: number): LlmMessage[] {
  if (turn.role === 'user') {
    return [{ role: 'user', content: escapeForPrompt(turn.text) }];
  }

  const callId = `${RESPOND_TOOL_NAME}-${index}`;
  const respondCall: LlmMessage[] = [
    {
      role: 'assistant',
      content: '',
      tool_calls: [
        {
          id: callId,
          type: 'function',
          function: { name: RESPOND_TOOL_NAME, arguments: toPromptSafeJson(turn.reply) }
        }
      ]
    },
    { role: 'tool', content: 'Shown to the user.', tool_call_id: callId }
  ];

  return respondCall;
}

// Some chat templates require turns to alternate, so a note on what the user did with a card and
// the user's next message become one turn
function joinUserTurns(messages: LlmMessage[]): LlmMessage[] {
  const joinedMessages = messages.reduce<LlmMessage[]>((joined, message) => {
    const last = joined.at(-1);

    if (last?.role !== 'user' || message.role !== 'user') {
      return [...joined, message];
    }

    const nextJoined: LlmMessage[] = [
      ...joined.slice(0, -1),
      { role: 'user', content: `${last.content}\n\n${message.content}` }
    ];

    return nextJoined;
  }, []);

  return joinedMessages;
}

// Entities would be copied back into notes on a revision, while JSON unicode escapes keep the
// brackets out of the prompt and still parse back to the same text
function toPromptSafeJson(value: unknown): string {
  const promptSafeJson = JSON.stringify(value).replace(/[<>]/g, (char) => JSON_ESCAPES[char]);

  return promptSafeJson;
}
