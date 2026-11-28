import type { AssistantRequest, AssistantResponse, Turn } from '../../shared/assistant-contracts';
import { MAX_ASSISTANT_TEXT_CHARS, MAX_HISTORY_TURNS } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type { AssistantScope } from '../contexts/AssistantContext';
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

const NO_REPLY: AssistantReply = { isDisabled: false, shouldShrinkPanel: false };

export function createMessage(
  role: AssistantMessage['role'],
  text: string,
  extras: Partial<Omit<AssistantMessage, 'id' | 'role' | 'text'>> = {}
): AssistantMessage {
  return { id: crypto.randomUUID(), role, text, ...extras };
}

export function buildAssistantRequest(
  scope: AssistantScope,
  message: string,
  history: Turn[]
): AssistantRequest {
  return { area: scope.area, message, history, context: scope.buildContext() };
}

// Turns a round trip into what the panel shows and what the next request remembers
export function toAssistantReply(
  result: Result<AssistantResponse>,
  scope: AssistantScope
): AssistantReply {
  if (!result.success) {
    return { ...NO_REPLY, message: createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE) };
  }

  const response = result.data;

  if (response.type === 'error') {
    return response.code === 'disabled'
      ? { ...NO_REPLY, isDisabled: true }
      : { ...NO_REPLY, message: toNotice(response.code) };
  }

  if (response.type === 'reply') {
    return {
      ...NO_REPLY,
      message: createMessage('assistant', response.text),
      assistantTurn: response.text
    };
  }

  const outcome = scope.onProposal(response.args);
  const message = outcomeToMessage(outcome);

  return {
    ...NO_REPLY,
    message,
    assistantTurn: message.text,
    // A patched form is on the page under the panel, so the panel makes room for it
    shouldShrinkPanel: outcome.kind === 'applied'
  };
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

function toNotice(
  code: Extract<AssistantResponse, { type: 'error' }>['code']
): AssistantMessage | undefined {
  const text = ASSISTANT_ERROR_NOTICES[code];

  return text ? createMessage('notice', text) : undefined;
}

function outcomeToMessage(outcome: ProposalOutcome): AssistantMessage {
  switch (outcome.kind) {
    case 'applied':
      return createMessage('assistant', outcome.summary);
    case 'awaiting_approval':
      return createMessage('assistant', APPROVAL_PROMPT, {
        card: outcome.card,
        cardState: 'pending'
      });
    case 'needs_clarification':
      return createMessage('assistant', outcome.question);
    case 'rejected':
      return createMessage('assistant', outcome.reason);
  }
}
