import type { ErrorCode, Turn } from '../../shared/assistant-contracts';
import { MAX_HISTORY_TURNS } from '../../shared/assistant-tools';
import { ASSISTANT_ERROR_NOTICES } from '../constants';
import type {
  ApprovalCard,
  ProposalOutcome,
  ResolvedSession,
  TranscriptEntry
} from '../types/assistant-types';

const APPROVAL_PROMPT = 'Here is what I have. Review it, then save.';

export function createEntry(
  role: TranscriptEntry['role'],
  text: string,
  extras: Partial<Omit<TranscriptEntry, 'id' | 'role' | 'text'>> = {}
): TranscriptEntry {
  return { id: crypto.randomUUID(), role, text, ...extras };
}

export function capHistory(history: readonly Turn[]): Turn[] {
  return history.slice(-MAX_HISTORY_TURNS);
}

export function getAssistantErrorNotice(code: ErrorCode): string | undefined {
  return ASSISTANT_ERROR_NOTICES[code];
}

export function outcomeToEntry(outcome: ProposalOutcome): TranscriptEntry {
  switch (outcome.kind) {
    case 'applied':
      return createEntry('assistant', outcome.summary, { outcomeKind: outcome.kind });
    case 'awaiting_approval':
      return createEntry('assistant', APPROVAL_PROMPT, {
        card: outcome.card,
        cardState: 'pending',
        outcomeKind: outcome.kind
      });
    case 'needs_clarification':
      return createEntry('assistant', outcome.question, { outcomeKind: outcome.kind });
    case 'rejected':
      return createEntry('assistant', outcome.reason, { outcomeKind: outcome.kind });
  }
}

export type ApprovalRow = {
  label: string;
  value: string;
  isDefaulted: boolean;
};

export function getApprovalRows(card: ApprovalCard): ApprovalRow[] {
  const isDefaulted = (field: keyof ResolvedSession) => card.defaulted.includes(field);
  const rows: ApprovalRow[] = [
    { label: 'Vehicle', value: card.display.vehicle, isDefaulted: isDefaulted('vehicleId') },
    { label: 'Location', value: card.display.location, isDefaulted: isDefaulted('locationId') },
    { label: 'Energy', value: card.display.energy, isDefaulted: isDefaulted('energyKwh') },
    { label: 'Rate', value: card.display.rate, isDefaulted: isDefaulted('ratePerKwh') },
    { label: 'When', value: card.display.chargedAt, isDefaulted: isDefaulted('chargedAt') }
  ];

  return card.display.notes
    ? [...rows, { label: 'Notes', value: card.display.notes, isDefaulted: false }]
    : rows;
}
