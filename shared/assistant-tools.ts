import { z } from 'zod';
import type { AssistantRequest, AssistantResponse } from './assistant-types';

// argsSchema only shapes what the model is told; calls are validated by toolCallSchema below.
// Point both at the same args schema when adding a tool, or the model and the validator will disagree
export type ToolDefinition = {
  name: ToolName;
  description: string;
  argsSchema: z.ZodType;
};

export const SHORT_ID_LENGTH = 5;
export const MAX_HISTORY_EXCHANGES = 4;
// The longest exchange is a card: the user turn, the tool call, its result and the card's text
export const MAX_HISTORY_TURNS = MAX_HISTORY_EXCHANGES * 4;
export const MAX_MESSAGE_CHARS = 500;
export const MAX_ASSISTANT_TEXT_CHARS = 2000;
export const MAX_TOOL_RESULT_CHARS = 1000;
export const MAX_REFS = 50;
export const MAX_CONTEXT_SESSIONS = 30;
export const MAX_NAME_CHARS = 100;
export const MAX_NOTES_CHARS = 200;
export const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const METRICS = [
  'totalCost',
  'totalEnergy',
  'sessionCount',
  'avgRate',
  'avgCostPerSession',
  'totalMiles',
  'efficiency',
  'costPerMile',
  'gasSavings'
] as const;

export const errorCodeSchema = z.enum([
  'invalid_request',
  'disabled',
  'rate_limited',
  'quota_exhausted',
  'model_error',
  'unavailable'
]);

const localDateTimeSchema = z.string().regex(LOCAL_DATE_TIME_PATTERN);
const shortIdSchema = z.string().min(1).max(40);
// Letters, digits, underscores and hyphens only, since the id goes into the prompt unescaped
const toolCallIdSchema = z.string().regex(/^[\w-]{1,64}$/);

// Ids are checked against local data on the client, so a wrong one becomes a question instead of being dropped here.
// Not strict, so a field the model invents is dropped instead of failing the whole call
export const proposeSessionArgsSchema = z.object({
  action: z.enum(['create', 'update']),
  sessionId: shortIdSchema.optional(),
  vehicleId: shortIdSchema.optional(),
  locationId: shortIdSchema.optional(),
  energyKwh: z.number().positive().optional(),
  ratePerKwh: z.number().min(0).optional(),
  chargedAt: localDateTimeSchema.optional(),
  odometer: z.number().int().min(0).optional(),
  gasPricePerGallon: z.number().min(0).optional(),
  notes: z.string().max(MAX_NOTES_CHARS).optional()
});

// Not strict, like proposeSessionArgsSchema, so a field the model invents is dropped
export const askStatsArgsSchema = z.object({
  metrics: z.array(z.enum(METRICS)).min(1).max(3),
  groupBy: z.enum(['location', 'vehicle', 'month']).optional(),
  sort: z.enum(['highest', 'lowest']).optional()
});

// Every tool any area offers, so a tool call's arguments are typed by the tool that made it
export const toolCallSchema = z.discriminatedUnion('tool', [
  z.object({ tool: z.literal('proposeSession'), args: proposeSessionArgsSchema }),
  z.object({ tool: z.literal('askStats'), args: askStatsArgsSchema })
]);

const refSchema = z.strictObject({
  id: shortIdSchema,
  name: z.string().max(MAX_NAME_CHARS)
});

const contextSessionSchema = z.strictObject({
  id: shortIdSchema,
  vehicleId: shortIdSchema,
  locationId: shortIdSchema,
  energyKwh: z.number(),
  ratePerKwh: z.number(),
  chargedAt: localDateTimeSchema,
  notes: z.string().max(MAX_NOTES_CHARS).optional()
});

// A plain union, since text and tool call turns share the assistant role; strict objects keep them apart
const turnSchema = z.union([
  z.strictObject({ role: z.literal('user'), text: z.string().max(MAX_MESSAGE_CHARS) }),
  z.strictObject({ role: z.literal('assistant'), text: z.string().max(MAX_ASSISTANT_TEXT_CHARS) }),
  z.strictObject({
    role: z.literal('assistant'),
    toolCallId: toolCallIdSchema,
    call: toolCallSchema
  }),
  z.strictObject({
    role: z.literal('tool'),
    toolCallId: toolCallIdSchema,
    text: z.string().max(MAX_TOOL_RESULT_CHARS)
  })
]);

const messageSchema = z.string().trim().min(1).max(MAX_MESSAGE_CHARS);
const historySchema = z.array(turnSchema).max(MAX_HISTORY_TURNS);

const sessionContextSchema = z.strictObject({
  now: localDateTimeSchema,
  timeZone: z.string().max(64),
  vehicles: z.array(refSchema).max(MAX_REFS),
  locations: z.array(refSchema).max(MAX_REFS),
  sessions: z.array(contextSessionSchema).max(MAX_CONTEXT_SESSIONS),
  hasMoreSessions: z.boolean()
});

const dashboardContextSchema = z.strictObject({
  now: localDateTimeSchema,
  timeZone: z.string().max(64),
  filter: z.strictObject({
    range: z.string().max(MAX_NAME_CHARS),
    vehicle: z.string().max(MAX_NAME_CHARS).nullable(),
    location: z.string().max(MAX_NAME_CHARS).nullable()
  }),
  vehicles: z.array(z.string().max(MAX_NAME_CHARS)).max(MAX_REFS),
  locations: z.array(z.string().max(MAX_NAME_CHARS)).max(MAX_REFS)
});

// Each area has its own context, so a request with another area's context is rejected
export const assistantRequestSchema: z.ZodType<AssistantRequest> = z.discriminatedUnion('area', [
  z.strictObject({
    area: z.literal('sessions'),
    message: messageSchema,
    history: historySchema,
    context: sessionContextSchema
  }),
  z.strictObject({
    area: z.literal('dashboard'),
    message: messageSchema,
    history: historySchema,
    context: dashboardContextSchema
  })
]);

// The client checks the Worker's reply too, so a bad deploy cannot hand malformed data to the resolver
export const assistantResponseSchema: z.ZodType<AssistantResponse> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('reply'), text: z.string() }),
  z.object({ type: z.literal('tool_call'), call: toolCallSchema }),
  z.object({ type: z.literal('error'), code: errorCodeSchema })
]);

export type ProposeSessionArgs = z.infer<typeof proposeSessionArgsSchema>;
export type AskStatsArgs = z.infer<typeof askStatsArgsSchema>;
export type Metric = (typeof METRICS)[number];
export type ToolCall = z.infer<typeof toolCallSchema>;
export type ToolName = ToolCall['tool'];
export type ErrorCode = z.infer<typeof errorCodeSchema>;
