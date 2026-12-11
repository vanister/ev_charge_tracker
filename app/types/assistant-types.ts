import type { AskStatsArgs, ProposeSessionArgs } from '../../shared/assistant-tools';
import type { AssistantArea, Turn } from '../../shared/assistant-types';
import type {
  ChargingSessionRecord,
  LocationRecord,
  SettingsRecord,
  VehicleRecord
} from '../data/data-types';
import type { UserPreferences } from './preference-types';
import type { DateTimeFormatPrefs } from './shared-types';

export type AssistantPanelSize = 'half' | 'full';

// Every field the session form has; cost is derived on save
export type ResolvedSession = Omit<ChargingSessionRecord, 'id' | 'costCents'>;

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
  // What the model sent, replayed in the history so it can revise the proposal without decoding display text
  args: ProposeSessionArgs;
};

export type AnswerRow = {
  label: string;
  value: string;
};

export type AnswerCard = {
  // What the model sent, replayed in the history so a follow-up can build on the answer
  args: AskStatsArgs;
  title: string;
  rows: AnswerRow[];
  // The filters the numbers were computed under, so the user can tell what they cover
  scope: string;
};

// replaced means a newer proposal in the same conversation took its place
export type CardState = 'pending' | 'approved' | 'discarded' | 'replaced';

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  card?: ApprovalCard;
  cardState?: CardState;
  answer?: AnswerCard;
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
  // The gas price a new session starts with, as on the session form
  defaultGasPriceCents: number;
  dateTimePrefs?: DateTimeFormatPrefs;
};

// Local data a stats question is answered from
export type StatsData = {
  filteredSessions: ChargingSessionRecord[];
  // Unfiltered, since mileage estimates look at neighboring sessions
  allSessions: ChargingSessionRecord[];
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  settings: SettingsRecord | null;
  selectedVehicle: VehicleRecord | null;
  scope: string;
};

// A page's assistant setup, built from the page's own data
export type ClientAssistantArea = {
  area: AssistantArea;
  // Builds the request from the page's data, posts it and resolves any tool call
  requestReply: (message: string, history: Turn[]) => Promise<AssistantReply>;
};
