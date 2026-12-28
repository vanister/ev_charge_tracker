import type {
  AssistantResponse,
  Lookup,
  ProposalOutcome,
  SessionContext,
  SessionsRequest,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_EXCHANGES,
  type FindSessions,
  type ProposeSession,
  type SessionResponse
} from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type { AssistantMessage, AssistantReply, CardState } from '../types/assistant-types';
import { generateId } from '../utilities/dataUtils';

// A lookup and its answer, so both survive in the history
const MAX_REPLIES_PER_EXCHANGE = 2;
const NO_REPLY: AssistantReply = { isDisabled: false };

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
  context: SessionContext,
  lookup?: Lookup
): SessionsRequest {
  const assistantRequest: SessionsRequest = {
    area: 'sessions',
    message,
    history,
    context,
    ...(lookup && { lookup })
  };

  return assistantRequest;
}

// Only user messages that got an assistant reply are kept, so each user turn is followed by the
// assistant's replies, with what the user did with their cards
export function toHistory(messages: AssistantMessage[]): Turn[] {
  const history = toExchanges(messages)
    .filter((exchange) => exchange.length > 1)
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, ...replies]): Turn[] => [
      { role: 'user', text: message.text },
      ...replies.slice(-MAX_REPLIES_PER_EXCHANGE).map(toAssistantTurn)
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
  resolve: (proposal: ProposeSession) => AssistantMessage,
  resolveLookup: (findSessions: FindSessions) => AssistantMessage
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

  if (reply.type === 'lookup') {
    const lookupMessage = resolveLookup(reply.findSessions);
    const message = lookupMessage.card ? { ...lookupMessage, reply } : toQuestion(lookupMessage);

    return { ...NO_REPLY, message };
  }

  if (reply.type !== 'proposal') {
    return { ...NO_REPLY, message: createMessage('assistant', reply.text, { reply }) };
  }

  // Every proposal goes to the area's resolver, which turns it into an approval card or a
  // question, so the model never changes data on its own
  const resolved = resolve(reply.proposeSession);

  if (resolved.card?.type !== 'proposal') {
    return { ...NO_REPLY, message: toQuestion(resolved) };
  }

  // The model's lead-in replaces a card's fixed text but stays in front of the app's callout of
  // the fields it filled in
  const text = reply.text
    ? [reply.text, resolved.card.proposal.callout].filter(Boolean).join(' ')
    : resolved.text;

  const assistantReply: AssistantReply = { ...NO_REPLY, message: { ...resolved, text, reply } };

  return assistantReply;
}

// Each user message with the assistant messages up to the next one, leaving out notices
function toExchanges(messages: AssistantMessage[]): AssistantMessage[][] {
  const exchanges = messages
    .filter((message) => message.role !== 'notice')
    .reduce<AssistantMessage[][]>((groups, message) => {
      if (message.role === 'user') {
        return [...groups, [message]];
      }

      const current = groups.at(-1);

      return current ? [...groups.slice(0, -1), [...current, message]] : groups;
    }, []);

  return exchanges;
}

// A question the app asked keeps its own text, since it asks for a specific missing field, and is
// replayed as the question it became
function toQuestion(message: AssistantMessage): AssistantMessage {
  const text = clampText(message.text, MAX_ASSISTANT_TEXT_CHARS);
  const question: AssistantMessage = { ...message, reply: { type: 'question', text } };

  return question;
}

function toAssistantTurn(message: AssistantMessage): Turn {
  const outcome = toOutcome(message.card?.state);
  const matched = message.card?.type === 'lookup' ? message.card.matched : undefined;
  const turn: Turn = {
    role: 'assistant',
    reply: toReplayedReply(message),
    ...(outcome && { outcome }),
    // != null because a lookup that found 0 sessions is a real count
    ...(matched != null && { matched })
  };

  return turn;
}

// The model's own JSON is replayed as it wrote it, so it sees its replies in the shape it must
// answer in. A message without one is shown text, replayed as an answer
function toReplayedReply(message: AssistantMessage): SessionResponse {
  return (
    message.reply ?? { type: 'answer', text: clampText(message.text, MAX_ASSISTANT_TEXT_CHARS) }
  );
}

// A card the user has not acted on, or a newer proposal replaced, has no outcome
function toOutcome(cardState?: CardState): ProposalOutcome | undefined {
  const outcome = cardState === 'approved' || cardState === 'discarded' ? cardState : undefined;

  return outcome;
}
