import type { ErrorCode, ProposeSessionArgs } from './assistant-tools';

export type AssistantArea = 'sessions';

// The first few characters of a record id, which the model copies more reliably than a full uuid
export type ShortId = string;

export type Turn = {
  role: 'user' | 'assistant';
  text: string;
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
};

export type AssistantRequest = {
  area: AssistantArea;
  message: string;
  history: Turn[];
  context: SessionContext;
};

export type AssistantResponse =
  | { type: 'reply'; text: string }
  | { type: 'proposal'; area: AssistantArea; tool: 'proposeSession'; args: ProposeSessionArgs }
  | { type: 'error'; code: ErrorCode; message: string };
