import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../data/data-types';
import type { UserPreferences } from './preference-types';
import type { DateTimeFormatPrefs } from './shared-types';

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

// A proposal either becomes a card to approve, or a short message asking for what is missing
export type ProposalOutcome =
  | { kind: 'card'; card: ApprovalCard }
  | { kind: 'message'; text: string };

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
};

// Local data a request is built from and a proposal is checked against
export type AssistantData = {
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  sessions: ChargingSessionRecord[];
  preferences: UserPreferences;
  dateTimePrefs?: DateTimeFormatPrefs;
};
