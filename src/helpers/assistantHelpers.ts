import type { ErrorCode, Turn } from '../../shared/assistant-contracts';
import { MAX_HISTORY_TURNS } from '../../shared/assistant-tools';
import { ASSISTANT_ERROR_NOTICES } from '../constants';
import type { ProposalOutcome, TranscriptEntry } from '../types/assistant-types';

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
