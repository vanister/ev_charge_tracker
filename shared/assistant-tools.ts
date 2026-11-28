import { z } from 'zod';
import type { AssistantArea, AssistantRequest } from './assistant-contracts';

export const TOOLS_VERSION = '1';
export const MAX_FIND_SESSIONS_RESULTS = 10;
export const MAX_HISTORY_TURNS = 8;
export const MAX_MESSAGE_CHARS = 500;

// Assistant replies can be longer than a user message, but the history sent back stays bounded
const MAX_ASSISTANT_TEXT_CHARS = 4000;
export const MAX_REFS = 50;
export const MAX_NAME_CHARS = 100;
export const MAX_NOTES_CHARS = 200;

export const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const localDateTimeSchema = z.string().regex(LOCAL_DATE_TIME_PATTERN);

export const handleSchema = z.string().regex(/^[vls]\d+$/);

export const proposeSessionArgsSchema = z.strictObject({
  action: z.enum(['create', 'update']),
  session: handleSchema.optional(),
  vehicle: z.string().max(MAX_NAME_CHARS).optional(),
  location: z.string().max(MAX_NAME_CHARS).optional(),
  energyKwh: z.number().positive().optional(),
  ratePerKwh: z.number().min(0).optional(),
  chargedAt: localDateTimeSchema.optional(),
  notes: z.string().max(MAX_NOTES_CHARS).optional()
});

export const findSessionsArgsSchema = z.strictObject({
  from: localDateTimeSchema.optional(),
  to: localDateTimeSchema.optional(),
  vehicle: handleSchema.optional(),
  location: handleSchema.optional(),
  limit: z.number().int().positive().optional()
});

export const sessionSummarySchema = z.strictObject({
  handle: handleSchema,
  vehicle: z.string().max(MAX_NAME_CHARS),
  location: z.string().max(MAX_NAME_CHARS),
  energyKwh: z.number(),
  ratePerKwh: z.number(),
  chargedAt: localDateTimeSchema,
  notes: z.string().max(MAX_NOTES_CHARS).optional()
});

export type ProposeSessionArgs = z.infer<typeof proposeSessionArgsSchema>;
export type FindSessionsArgs = z.infer<typeof findSessionsArgsSchema>;
export type SessionSummary = z.infer<typeof sessionSummarySchema>;

export type ToolDefinition = {
  area: AssistantArea;
  name: string;
  kind: 'read' | 'propose';
  runsOn: 'client' | 'worker';
  description: string;
  argsSchema: z.ZodType;
};

const refSchema = z.strictObject({
  handle: handleSchema,
  name: z.string().max(MAX_NAME_CHARS)
});

const toolResultSchema = z.strictObject({
  callId: z.string().max(64),
  result: z.array(sessionSummarySchema).max(MAX_FIND_SESSIONS_RESULTS)
});

const turnSchema = z.discriminatedUnion('role', [
  z.strictObject({ role: z.literal('user'), text: z.string().max(MAX_MESSAGE_CHARS) }),
  z.strictObject({ role: z.literal('assistant'), text: z.string().max(MAX_ASSISTANT_TEXT_CHARS) }),
  z.strictObject({
    role: z.literal('tool_call'),
    callId: z.string().max(64),
    tool: z.literal('findSessions'),
    args: findSessionsArgsSchema
  }),
  z.strictObject({
    role: z.literal('tool_result'),
    callId: z.string().max(64),
    result: toolResultSchema.shape.result
  })
]);

const sessionContextSchema = z.strictObject({
  now: localDateTimeSchema,
  timeZone: z.string().max(64),
  mode: z.enum(['add', 'edit']),
  vehicles: z.array(refSchema).max(MAX_REFS),
  locations: z.array(refSchema).max(MAX_REFS),
  editing: sessionSummarySchema.optional()
});

export const assistantRequestSchema: z.ZodType<AssistantRequest> = z.strictObject({
  area: z.literal('sessions'),
  message: z.string().min(1).max(MAX_MESSAGE_CHARS).optional(),
  history: z.array(turnSchema).max(MAX_HISTORY_TURNS),
  context: sessionContextSchema,
  toolResult: toolResultSchema.optional()
});
