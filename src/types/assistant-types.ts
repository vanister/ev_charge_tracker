import type {
  AssistantArea,
  AssistantEvent,
  SessionContext,
  ToolResult
} from '../../shared/assistant-contracts';
import type { Result } from './shared-types';

export type ProposalEvent = Extract<AssistantEvent, { type: 'proposal' }>;
export type ToolCallEvent = Extract<AssistantEvent, { type: 'tool_call' }>;

export type ResolvedSession = {
  sessionId?: string;
  vehicleId: string;
  locationId: string;
  energyKwh: number;
  ratePerKwh: number;
  chargedAt: number;
  notes?: string;
};

export type ApprovalCard = {
  action: 'create' | 'update';
  session: ResolvedSession;
  display: {
    vehicle: string;
    location: string;
    energy: string;
    rate: string;
    chargedAt: string;
    notes?: string;
  };
  // Fields the assistant filled in on its own, so the user can spot them before saving
  defaulted: (keyof ResolvedSession)[];
};

export type ProposalOutcome =
  | { kind: 'applied'; summary: string }
  | { kind: 'awaiting_approval'; card: ApprovalCard }
  | { kind: 'needs_clarification'; question: string }
  | { kind: 'rejected'; reason: string };

export type AssistantScope = {
  area: AssistantArea;
  mode: 'list' | 'add' | 'edit';
  sessionId?: string;
  buildContext: () => SessionContext;
  runTool: (call: ToolCallEvent) => Promise<Result<ToolResult>>;
  onProposal: (proposal: ProposalEvent) => ProposalOutcome;
  approve: (card: ApprovalCard) => Promise<Result<void>>;
  openInForm: (card: ApprovalCard) => void;
};

export type TranscriptEntry = {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  card?: ApprovalCard;
  cardState?: 'pending' | 'saved' | 'discarded';
  // Lets the panel collapse when an outcome needs the page underneath to be seen
  outcomeKind?: ProposalOutcome['kind'];
};

export type UseAssistantResult = {
  transcript: TranscriptEntry[];
  isSending: boolean;
  send: (text: string) => Promise<void>;
  approve: (entryId: string) => Promise<void>;
  discard: (entryId: string) => void;
  openInForm: (entryId: string) => void;
  reset: () => void;
};
