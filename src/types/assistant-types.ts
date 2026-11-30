import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../data/data-types';
import type { UserPreferences } from './preference-types';
import type { DateTimeFormatPrefs } from './shared-types';

export type AssistantPanelSize = 'half' | 'full';

// The fields a chat can set; cost is derived and gas price and odometer stay with the form
export type ResolvedSession = Omit<
  ChargingSessionRecord,
  'id' | 'costCents' | 'gasPriceCents' | 'odometer'
>;

export type SessionField = keyof ResolvedSession;

export type ApprovalRow = {
  label: string;
  value: string;
  // Filled in by the assistant on its own, so the user can spot it before approving
  isDefaulted: boolean;
};

export type ApprovalCard = {
  // Set for an update, missing for a new session
  sessionId?: string;
  session: ResolvedSession;
  rows: ApprovalRow[];
};

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  card?: ApprovalCard;
  cardState?: 'pending' | 'approved' | 'discarded';
};

// What one round trip adds to the conversation
export type AssistantReply = {
  message?: AssistantMessage;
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
