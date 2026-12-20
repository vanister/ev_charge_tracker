import type { ErrorCode, SessionResponse } from './assistant-tools';

export type AssistantArea = 'sessions';

// The first few characters of a record id, which the model copies more reliably than a full uuid
export type ShortId = string;

// An assistant turn replays the JSON the model wrote, so it sees its own replies in the shape it
// must answer in. What the user did with a card rides in a user turn as a note, since a field the
// model never wrote would be copied into its next reply
export type Turn = { role: 'user'; text: string } | { role: 'assistant'; reply: SessionResponse };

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
  notes?: string;
};

// Dates are local date-time strings (YYYY-MM-DDTHH:mm) plus timeZone, so the model never does timestamp math
export type SessionContext = {
  now: string;
  timeZone: string;
  vehicles: ContextRef[];
  locations: ContextRef[];
  // Only the sessions on screen in the list, which are the only ones the assistant may change
  sessions: ContextSession[];
  // The list shows more sessions than fit, so the model can tell a missing session from a hidden one
  hasMoreSessions: boolean;
};

export type SessionsRequest = {
  area: 'sessions';
  message: string;
  history: Turn[];
  context: SessionContext;
};

export type AssistantRequest = SessionsRequest;

export type AssistantResponse =
  | { type: 'final'; reply: SessionResponse }
  | { type: 'error'; code: ErrorCode };
