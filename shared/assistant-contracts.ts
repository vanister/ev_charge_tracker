import type { FindSessionsArgs, ProposeSessionArgs, SessionSummary } from './assistant-tools';

export type AssistantArea = 'sessions';

// Local date-time strings (YYYY-MM-DDTHH:mm) plus timeZone are used instead of epoch ms so the
// model never has to do timestamp math
export type Handle = string;

export type Ref = {
  handle: Handle;
  name: string;
};

export type ErrorCode =
  | 'invalid_request'
  | 'disabled'
  | 'rate_limited'
  | 'quota_exhausted'
  | 'model_error'
  | 'unavailable';

export type AssistantEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'proposal'; area: AssistantArea; tool: 'proposeSession'; args: ProposeSessionArgs }
  | { type: 'tool_call'; callId: string; tool: 'findSessions'; args: FindSessionsArgs }
  | { type: 'error'; code: ErrorCode; message: string }
  | { type: 'done' };

export type Turn =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string }
  | { role: 'tool_call'; callId: string; tool: 'findSessions'; args: FindSessionsArgs }
  | { role: 'tool_result'; callId: string; result: SessionSummary[] };

export type ToolResult = {
  callId: string;
  result: SessionSummary[];
};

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
  message?: string;
  history: Turn[];
  context: SessionContext;
  toolResult?: ToolResult;
};
