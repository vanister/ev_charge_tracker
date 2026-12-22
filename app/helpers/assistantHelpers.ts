import type {
  AssistantResponse,
  ProposalOutcome,
  SessionContext,
  SessionsRequest,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_EXCHANGES,
  type ProposeSession,
  type SessionResponse
} from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type { AssistantMessage, AssistantReply, CardState } from '../types/assistant-types';
import { generateId } from '../utilities/dataUtils';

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
  context: SessionContext
): SessionsRequest {
  const assistantRequest: SessionsRequest = { area: 'sessions', message, history, context };

  return assistantRequest;
}

// Only user messages that got an assistant reply are kept, so each user turn is followed by the
// assistant's reply, with what the user did with its card
export function toHistory(messages: AssistantMessage[]): Turn[] {
  const history = messages
    .slice(1)
    .map((reply, index) => [messages[index], reply] as const)
    .filter(([message, reply]) => message.role === 'user' && reply.role === 'assistant')
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, reply]): Turn[] => [
      { role: 'user', text: message.text },
      toAssistantTurn(reply)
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

function toAssistantTurn(message: AssistantMessage): Turn {
  const outcome = toOutcome(message.cardState);
  const turn: Turn = {
    role: 'assistant',
    reply: toReplayedReply(message),
    ...(outcome && { outcome })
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
