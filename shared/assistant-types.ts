import type { ErrorCode, ToolCall } from './assistant-tools';

export type AssistantArea = 'sessions' | 'dashboard';

// The first few characters of a record id, which the model copies more reliably than a full uuid
export type ShortId = string;

// A tool call is replayed as the call the model made and a tool result with what became of it,
// so the model sees its own calls in the standard shape instead of a text description it might copy
export type Turn =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string }
  | { role: 'assistant'; toolCallId: string; call: ToolCall }
  | { role: 'tool'; toolCallId: string; text: string };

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

// now is a local date-time string (YYYY-MM-DDTHH:mm) in timeZone, like SessionContext's. A null
// vehicle or location filter means all of them
export type DashboardContext = {
  now: string;
  timeZone: string;
  filter: { range: string; vehicle: string | null; location: string | null };
  vehicles: string[];
  locations: string[];
};

export type SessionsRequest = {
  area: 'sessions';
  message: string;
  history: Turn[];
  context: SessionContext;
};

export type DashboardRequest = {
  area: 'dashboard';
  message: string;
  history: Turn[];
  context: DashboardContext;
};

export type AssistantRequest = SessionsRequest | DashboardRequest;

export type AssistantResponse =
  | { type: 'reply'; text: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'error'; code: ErrorCode };
