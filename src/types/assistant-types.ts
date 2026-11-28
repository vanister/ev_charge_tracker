import type { ChargingSessionRecord } from '../data/data-types';

export type AssistantMode = 'list' | 'add' | 'edit';

export type AssistantPanelSize = 'half' | 'full';

// The fields a chat can set; cost is derived and gas price and odometer stay with the form
export type ResolvedSession = Omit<
  ChargingSessionRecord,
  'id' | 'costCents' | 'gasPriceCents' | 'odometer'
> & {
  sessionId?: string;
};

export type SessionField = keyof ResolvedSession;

export type ApprovalCard = {
  action: 'create' | 'update';
  session: ResolvedSession;
  // Display text keyed by the same fields as the session it describes
  display: Partial<Record<SessionField, string>>;
  // Fields the assistant filled in on its own, so the user can spot them before saving
  defaulted: SessionField[];
};

export type ApprovalRow = {
  label: string;
  value: string;
  isDefaulted: boolean;
};

export type ProposalOutcome =
  | { kind: 'applied'; summary: string }
  | { kind: 'awaiting_approval'; card: ApprovalCard }
  | { kind: 'needs_clarification'; question: string }
  | { kind: 'rejected'; reason: string };

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  card?: ApprovalCard;
  cardState?: 'pending' | 'saved' | 'discarded';
};

// What one round trip adds to the conversation
export type AssistantReply = {
  message?: AssistantMessage;
  assistantTurn?: string;
  isDisabled: boolean;
  shouldShrinkPanel: boolean;
};
