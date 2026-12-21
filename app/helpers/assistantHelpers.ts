import type {
  AssistantResponse,
  SessionContext,
  SessionsRequest,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_EXCHANGES,
  MAX_MESSAGE_CHARS,
  type ProposeSession,
  type SessionResponse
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

// A pending card gets a note too, or the model takes its own proposal as saved and revises it with
// an update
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
  const message: AssistantMessage = { id: generateId(), role, text, ...extras };

  return message;
}

// The Worker rejects oversize fields, and stored names and notes have no length cap
export function clampText(text: string, max: number): string {
  const clamped = text.slice(0, max);

  return clamped;
}

export function buildAssistantRequest(
  message: string,
  history: Turn[],
  context: SessionContext
): SessionsRequest {
  const assistantRequest: SessionsRequest = { area: 'sessions', message, history, context };

  return assistantRequest;
}

// Only user messages that got an assistant reply are kept, so each user turn is followed by the
// assistant's reply and any note on what the user did with its card
export function toHistory(messages: AssistantMessage[]): Turn[] {
  const history = messages
    .slice(1)
    .map((reply, index) => [messages[index], reply] as const)
    .filter(([message, reply]) => message.role === 'user' && reply.role === 'assistant')
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, reply]): Turn[] => [
      { role: 'user', text: message.text },
      { role: 'assistant', reply: toReplayedReply(reply) },
      ...toOutcomeNotes(reply)
    ]);

  return history;
}

export function createFailedReply(): AssistantReply {
  const failedReply: AssistantReply = {
    ...NO_REPLY,
    message: createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE)
  };

  return failedReply;
}

// Turns a round trip into what the panel shows
export function toAssistantReply(
  result: Result<AssistantResponse>,
  resolve: (proposal: ProposeSession) => AssistantMessage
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

  const { reply } = response;

  if (reply.type !== 'proposal') {
    return { ...NO_REPLY, message: createMessage('assistant', reply.text, { reply }) };
  }

  // Every proposal goes to the area's resolver, which turns it into an approval card or a
  // question, so the model never changes data on its own. A question keeps its own text, since it
  // asks for a specific missing field, and is replayed as the question it became
  const resolved = resolve(reply.proposeSession);

  if (!resolved.card) {
    const question = clampText(resolved.text, MAX_ASSISTANT_TEXT_CHARS);

    return { ...NO_REPLY, message: { ...resolved, reply: { type: 'question', text: question } } };
  }

  // The model's lead-in replaces a card's fixed text but stays in front of the app's callout of
  // the fields it filled in
  const text = reply.text
    ? [reply.text, resolved.card.callout].filter(Boolean).join(' ')
    : resolved.text;

  const assistantReply: AssistantReply = { ...NO_REPLY, message: { ...resolved, text, reply } };

  return assistantReply;
}

// The model's own JSON is replayed as it wrote it, so it sees its replies in the shape it must
// answer in. A message without one is shown text, replayed as an answer
function toReplayedReply(message: AssistantMessage): SessionResponse {
  return (
    message.reply ?? { type: 'answer', text: clampText(message.text, MAX_ASSISTANT_TEXT_CHARS) }
  );
}

// What the user did with a card rides in a user turn, since a field in the replayed JSON that the
// model never wrote would be copied into its next reply
function toOutcomeNotes(message: AssistantMessage): Turn[] {
  if (!message.card) {
    return [];
  }

  // The clamp leaves room for the brackets that mark the turn as an app note
  const outcome = describeOutcome(message.card, message.cardState ?? 'pending');
  const note = clampText(outcome, MAX_MESSAGE_CHARS - 2);

  const outcomeNotes: Turn[] = [{ role: 'user', text: `[${note}]` }];

  return outcomeNotes;
}

// Defaults are listed apart from the proposal, so a revision leaves them out and the app fills them
// in again. They come last because they hold stored names of any length, so the clamp trims them
// before the outcome
function describeOutcome(card: ApprovalCard, cardState: CardState): string {
  const defaults = card.rows
    .filter((row) => row.isDefaulted)
    .map((row) => `${row.label}: ${row.value}`)
    .join(', ');

  return defaults
    ? `${CARD_OUTCOMES[cardState]} The app filled in ${defaults}.`
    : CARD_OUTCOMES[cardState];
}
