import type { ErrorCode, FindSessions, SessionResponse } from './assistant-tools';

export type AssistantArea = 'sessions';

// The first few characters of a record id, which the model copies more reliably than a full uuid
export type ShortId = string;

// What the user did with a proposal's card
export type ProposalOutcome = 'approved' | 'discarded';

// An assistant turn replays the reply the model wrote. The outcome is left out when the user has not
// acted on the card, and the Worker turns it into the result of the model's tool call
export type Turn =
  | { role: 'user'; text: string }
  | {
      role: 'assistant';
      reply: SessionResponse;
      outcome?: ProposalOutcome;
      // How many sessions an approved lookup found
      matched?: number;
    };

export type ContextRef = {
  id: ShortId;
  name: string;
};

export type ContextSession = {
  id: ShortId;
  vehicleId: ShortId;
  locationId: ShortId;
  energyKwh: number;
  ratePerKwh: number;
  chargedAt: string;
  // Small models get weekdays wrong, so a day the user names is matched against this
  dayOfWeek: string;
  notes?: string;
};

// What the app fills in when the user names no vehicle or location, so the model leaves them out
// instead of asking. Missing when there is no clear default, and the app asks then
export type ContextDefaults = {
  vehicleId?: ShortId;
  locationId?: ShortId;
};

// Dates are local date-time strings (YYYY-MM-DDTHH:mm) plus timeZone, so the model never does timestamp math
export type SessionContext = {
  now: string;
  dayOfWeek: string;
  timeZone: string;
  vehicles: ContextRef[];
  locations: ContextRef[];
  defaults: ContextDefaults;
  // Only the sessions on screen in the list, which are the only ones the assistant may change
  sessions: ContextSession[];
  // The list shows more sessions than fit, so the model can tell a missing session from a hidden one
  hasMoreSessions: boolean;
};

// An approved lookup and what it found. matched and the totals cover every session that fits, while
// sessions is cut to the caps. The app adds the totals up, since the model gets long sums wrong
export type Lookup = {
  findSessions: FindSessions;
  matched: number;
  totalKwh: number;
  // In dollars, like the rates the model sees
  totalCost: number;
  sessions: ContextSession[];
};

export type SessionsRequest = {
  area: 'sessions';
  message: string;
  history: Turn[];
  context: SessionContext;
  // Sent with the question again once the user approves a lookup
  lookup?: Lookup;
};

export type AssistantRequest = SessionsRequest;

export type AssistantResponse =
  { type: 'final'; reply: SessionResponse } | { type: 'error'; code: ErrorCode };
