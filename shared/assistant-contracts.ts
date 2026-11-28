import type { ErrorCode, ProposeSessionArgs, SessionSummary } from './assistant-tools';

export type AssistantArea = 'sessions';

// Short per-conversation ids like v1, l2, s3, which small models copy more reliably than full ids
export type Handle = string;

export type Ref = {
  handle: Handle;
  name: string;
};

export type Turn = {
  role: 'user' | 'assistant';
  text: string;
};

// Dates are local date-time strings (YYYY-MM-DDTHH:mm) plus timeZone, so the model never does timestamp math
export type SessionContext = {
  now: string;
  timeZone: string;
  mode: 'add' | 'edit';
  vehicles: Ref[];
  locations: Ref[];
  editing?: SessionSummary;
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
