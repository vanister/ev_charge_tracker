import type {
  AssistantResponse,
  SessionContext,
  SessionsRequest,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_EXCHANGES,
  MAX_TOOL_RESULT_CHARS,
  type ToolCall
} from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type {
  ApprovalCard,
  AssistantMessage,
  AssistantReply,
  CardState
} from '../types/assistant-types';
import { generateId } from '../utilities/dataUtils';

const NO_REPLY: AssistantReply = { isDisabled: false };

const CARD_OUTCOMES: Record<CardState, string> = {
  pending: 'The user has not approved it yet.',
  approved: 'The user approved it and it is saved.',
  discarded: 'The user discarded it.',
  replaced: 'A newer proposal replaced it.'
};

export function createMessage(
  role: AssistantMessage['role'],
  text: string,
  extras: Partial<Omit<AssistantMessage, 'id' | 'role' | 'text'>> = {}
): AssistantMessage {
  return { id: generateId(), role, text, ...extras };
}

// The Worker rejects oversize fields, and stored names and notes have no length cap
export function clampText(text: string, max: number): string {
  return text.slice(0, max);
}

export function buildAssistantRequest(
  message: string,
  history: Turn[],
  context: SessionContext
): SessionsRequest {
  return { area: 'sessions', message, history, context };
}

// Only user messages that got an assistant reply are kept, so each user turn is followed by the assistant's turns
export function toHistory(messages: AssistantMessage[]): Turn[] {
  return messages
    .slice(1)
    .map((reply, index) => [messages[index], reply] as const)
    .filter(([message, reply]) => message.role === 'user' && reply.role === 'assistant')
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, reply]): Turn[] => [
      { role: 'user', text: message.text },
      ...toAssistantTurns(reply)
    ]);
}

export function createFailedReply(): AssistantReply {
  return { ...NO_REPLY, message: createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE) };
}

// Turns a round trip into what the panel shows
export function toAssistantReply(
  result: Result<AssistantResponse>,
  resolve: (call: ToolCall) => AssistantMessage
): AssistantReply {
  if (!result.success) {
    return createFailedReply();
  }

  const response = result.data;

  if (response.type === 'error' && response.code === 'disabled') {
    return { isDisabled: true };
  }

  if (response.type === 'error') {
    const notice = ASSISTANT_ERROR_NOTICES[response.code] ?? ASSISTANT_DEFAULT_ERROR_NOTICE;

    return { ...NO_REPLY, message: createMessage('notice', notice) };
  }

  if (response.type === 'reply') {
    return { ...NO_REPLY, message: createMessage('assistant', response.text) };
  }

  // Every tool call goes to the area's resolver, which turns it into an approval card or a
  // question, so the model never changes data on its own. A tool that needs no approval adds its
  // routing here. The model's lead-in replaces a card's fixed text but stays in front of the app's
  // callout of the fields it filled in. A question keeps its own text, since it asks for a specific
  // missing field
  const resolved = resolve(response.call);
  const message =
    resolved.card && response.text
      ? { ...resolved, text: [response.text, resolved.card.callout].filter(Boolean).join(' ') }
      : resolved;

  return { ...NO_REPLY, message };
}

// A card is replayed as the call the model made and its outcome, then the card's text,
// which keeps turns alternating for chat templates that expect an assistant reply after a tool
// result
function toAssistantTurns(message: AssistantMessage): Turn[] {
  const text = message.text.slice(0, MAX_ASSISTANT_TEXT_CHARS);

  if (!message.card) {
    return [{ role: 'assistant', text }];
  }

  return [
    {
      role: 'assistant',
      toolCallId: message.id,
      call: { tool: 'proposeSession', args: message.card.args }
    },
    {
      role: 'tool',
      toolCallId: message.id,
      text: describeOutcome(message.card, message.cardState ?? 'pending').slice(
        0,
        MAX_TOOL_RESULT_CHARS
      )
    },
    { role: 'assistant', text }
  ];
}

// Defaults are listed apart from the arguments, so a revision leaves them out and the app fills them in again.
// They come last because they hold stored names of any length, so the clamp trims them before the outcome
function describeOutcome(card: ApprovalCard, cardState: CardState): string {
  const defaults = card.rows
    .filter((row) => row.isDefaulted)
    .map((row) => `${row.label}: ${row.value}`)
    .join(', ');

  return defaults
    ? `${CARD_OUTCOMES[cardState]} The app filled in ${defaults}.`
    : CARD_OUTCOMES[cardState];
}
