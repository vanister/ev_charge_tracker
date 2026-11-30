import type {
  AssistantRequest,
  AssistantResponse,
  SessionContext,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_TURNS,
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
// Each exchange is a user turn and an assistant turn
const MAX_HISTORY_EXCHANGES = Math.floor(MAX_HISTORY_TURNS / 2);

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

export function buildAssistantRequest(
  message: string,
  history: Turn[],
  context: SessionContext
): AssistantRequest {
  return { area: 'sessions', message, history, context };
}

// Only user messages that got an assistant reply are kept, so turns alternate as the model expects
export function toHistory(messages: AssistantMessage[]): Turn[] {
  return messages
    .slice(1)
    .map((reply, index) => [messages[index], reply] as const)
    .filter(([message, reply]) => message.role === 'user' && reply.role === 'assistant')
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, reply]): Turn[] => [
      { role: 'user', text: message.text },
      { role: 'assistant', text: toHistoryText(reply).slice(0, MAX_ASSISTANT_TEXT_CHARS) }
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

  const message =
    response.type === 'reply' ? createMessage('assistant', response.text) : resolve(response.call);

  return { ...NO_REPLY, message };
}

// The model only sees text, so a card is sent as its arguments and outcome; without them it cannot revise or refer to it
function toHistoryText(message: AssistantMessage): string {
  return message.card ? describeCard(message.card, message.cardState ?? 'pending') : message.text;
}

// Defaults are listed apart from the arguments, so a revision leaves them out and the app fills them in again
function describeCard(card: ApprovalCard, cardState: CardState): string {
  const defaults = card.rows
    .filter((row) => row.isDefaulted)
    .map((row) => `${row.label}: ${row.value}`)
    .join(', ');

  return [
    `I called proposeSession with ${JSON.stringify(card.args)}.`,
    defaults ? `The app filled in ${defaults}.` : '',
    CARD_OUTCOMES[cardState]
  ]
    .filter((part) => !!part)
    .join(' ');
}
