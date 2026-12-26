import type { FindSessions, SessionResponse } from '../../shared/assistant-tools';
import type { AssistantArea, Turn } from '../../shared/assistant-types';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../data/data-types';
import type { UserPreferences } from './preference-types';
import type { DateTimeFormatPrefs } from './shared-types';

export type AssistantPanelSize = 'half' | 'full';

// Every field the session form has; cost is derived on save
export type ResolvedSession = Omit<ChargingSessionRecord, 'id' | 'costCents'>;

export type SessionField = keyof ResolvedSession;

export type ProposalRow = {
  label: string;
  value: string;
  // Filled in by the assistant on its own, so the user can spot it before approving
  isDefaulted: boolean;
};

export type SessionProposal = {
  // Set for an update, missing for a new session
  sessionId?: string;
  session: ResolvedSession;
  rows: ProposalRow[];
  // The app's note on the fields it filled in, kept apart so a model lead-in never replaces it
  callout?: string;
};

// replaced means a newer proposal took its place, or for a lookup, a newer message
export type CardState = 'pending' | 'approved' | 'discarded' | 'replaced';

// Everything a card under a message needs, told apart by type, so a new kind of card adds a member
// here rather than a field on the message
export type MessageCard = { state: CardState } & (
  | { type: 'proposal'; proposal: SessionProposal }
  // matched is how many sessions an approved lookup found
  | { type: 'lookup'; findSessions: FindSessions; matched?: number }
);

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  card?: MessageCard;
  // What the model sent, replayed in the history so it can revise a proposal without decoding
  // display text. A proposal the app turned into a question is kept as that question
  reply?: SessionResponse;
};

// What one round trip adds to the conversation
export type AssistantReply = {
  message?: AssistantMessage;
  isDisabled: boolean;
  // How many sessions the lookup behind this reply found
  matched?: number;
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

// A page's assistant setup, built from the page's own data
export type ClientAssistantArea = {
  area: AssistantArea;
  // Builds the request from the page's data, posts it and resolves any proposal
  requestReply: (message: string, history: Turn[]) => Promise<AssistantReply>;
  // Runs an approved lookup on the device and asks the question again with what it found
  answerLookup: (
    message: string,
    history: Turn[],
    findSessions: FindSessions
  ) => Promise<AssistantReply>;
};
