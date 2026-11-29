import type {
  AssistantRequest,
  AssistantResponse,
  SessionContext,
  Turn
} from '../../shared/assistant-contracts';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_TURNS,
  type ProposeSessionArgs
} from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type {
  ApprovalCard,
  ApprovalRow,
  AssistantMessage,
  AssistantReply,
  ProposalOutcome,
  SessionField
} from '../types/assistant-types';

const APPROVAL_PROMPT = 'Here is what I have. Review it, then save.';

const APPROVAL_LABELS: [SessionField, string][] = [
  ['vehicleId', 'Vehicle'],
  ['locationId', 'Location'],
  ['energyKwh', 'Energy'],
  ['ratePerKwh', 'Rate'],
  ['chargedAt', 'When'],
  ['notes', 'Notes']
];

const NO_REPLY: AssistantReply = { isDisabled: false };

export function createMessage(
  role: AssistantMessage['role'],
  text: string,
  extras: Partial<Omit<AssistantMessage, 'id' | 'role' | 'text'>> = {}
): AssistantMessage {
  return { id: crypto.randomUUID(), role, text, ...extras };
}

export function buildAssistantRequest(
  message: string,
  history: Turn[],
  context: SessionContext
): AssistantRequest {
  return { area: 'sessions', message, history, context };
}

// Turns a round trip into what the panel shows and what the next request remembers
export function toAssistantReply(
  result: Result<AssistantResponse>,
  resolve: (args: ProposeSessionArgs) => ProposalOutcome
): AssistantReply {
  if (!result.success) {
    return { ...NO_REPLY, message: createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE) };
  }

  const response = result.data;

  if (response.type === 'error') {
    return response.code === 'disabled'
      ? { isDisabled: true }
      : { ...NO_REPLY, message: toNotice(ASSISTANT_ERROR_NOTICES[response.code]) };
  }

  const message =
    response.type === 'reply'
      ? createMessage('assistant', response.text)
      : outcomeToMessage(resolve(response.args));

  return { ...NO_REPLY, message, assistantTurn: message.text };
}

// Only completed exchanges are remembered, so a failed send leaves no dangling user turn
export function appendExchange(history: Turn[], userText: string, assistantText: string): Turn[] {
  return [
    ...history,
    { role: 'user' as const, text: userText },
    { role: 'assistant' as const, text: assistantText.slice(0, MAX_ASSISTANT_TEXT_CHARS) }
  ].slice(-MAX_HISTORY_TURNS);
}

export function getApprovalRows(card: ApprovalCard): ApprovalRow[] {
  return APPROVAL_LABELS.filter(([field]) => !!card.display[field]).map(([field, label]) => ({
    label,
    value: card.display[field] ?? '',
    isDefaulted: card.defaulted.includes(field)
  }));
}

function toNotice(text: string | undefined): AssistantMessage | undefined {
  return text ? createMessage('notice', text) : undefined;
}

function outcomeToMessage(outcome: ProposalOutcome): AssistantMessage {
  return outcome.kind === 'card'
    ? createMessage('assistant', APPROVAL_PROMPT, { card: outcome.card, cardState: 'pending' })
    : createMessage('assistant', outcome.text);
}
