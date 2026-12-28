import { z } from 'zod';
import type { AssistantRequest, AssistantResponse } from './assistant-types';

// Read tools only, since a change to data is proposed in the final reply for the user to approve
export type ToolDefinition = {
  name: string;
  description: string;
  argsSchema: z.ZodType;
};

export const SHORT_ID_LENGTH = 5;
export const MAX_HISTORY_EXCHANGES = 4;
// An exchange is a user turn and up to two replies, a lookup and its answer. App versions still open
// from before outcomes send a note after each card as their third turn
export const MAX_HISTORY_TURNS = MAX_HISTORY_EXCHANGES * 3;
export const MAX_MESSAGE_CHARS = 500;
export const MAX_ASSISTANT_TEXT_CHARS = 2000;
export const MAX_REFS = 50;
export const MAX_CONTEXT_SESSIONS = 30;
export const MAX_NAME_CHARS = 100;
export const MAX_NOTES_CHARS = 200;
export const MAX_FOUND_SESSIONS = 100;
export const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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
const assistantTextSchema = z.string().max(MAX_ASSISTANT_TEXT_CHARS);

// Ids are checked against local data on the client, so a wrong one becomes a question instead of being dropped here.
// Not strict, so a field the model invents is dropped instead of failing the whole reply
export const proposeSessionSchema = z.object({
  type: z.enum(['add', 'update']),
  session: z
    .object({
      id: shortIdSchema.optional(),
      vehicleId: shortIdSchema.optional(),
      locationId: shortIdSchema.optional(),
      energyKwh: z.number().positive().optional(),
      ratePerKwh: z.number().min(0).optional(),
      chargedAt: localDateTimeSchema.optional(),
      odometer: z.number().int().min(0).optional(),
      gasPricePerGallon: z.number().min(0).optional(),
      notes: z.string().max(MAX_NOTES_CHARS).optional()
    })
    .optional()
});

// The lookup the model asks for, which the app runs on the device once the user approves it
export const findSessionsSchema = z.object({
  from: z
    .string()
    .regex(LOCAL_DATE_PATTERN)
    .optional()
    .describe('First day, YYYY-MM-DD. Leave out for no start.'),
  to: z
    .string()
    .regex(LOCAL_DATE_PATTERN)
    .optional()
    .describe('Last day, YYYY-MM-DD. Leave out for no end.'),
  vehicleId: shortIdSchema.optional(),
  locationId: shortIdSchema.optional(),
  order: z.enum(['asc', 'desc']).optional().describe('asc is oldest first, desc is newest first.'),
  limit: z.number().int().min(1).optional().describe('Leave out for every match.')
});

// The sessions area's final reply. The type lets the app route it and evals check its intent,
// and a proposal's text is null when the card's own text says enough
export const sessionResponseSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('answer'), text: assistantTextSchema.trim().min(1) }),
  z.object({ type: z.literal('question'), text: assistantTextSchema.trim().min(1) }),
  z.object({
    type: z.literal('proposal'),
    text: assistantTextSchema.nullable(),
    proposeSession: proposeSessionSchema
  }),
  z.object({ type: z.literal('lookup'), findSessions: findSessionsSchema })
]);

const refSchema = z.strictObject({
  id: shortIdSchema,
  name: z.string().max(MAX_NAME_CHARS)
});

// The longest English day of the week is Wednesday
const dayOfWeekSchema = z.string().max(9);

const contextSessionSchema = z.strictObject({
  id: shortIdSchema,
  vehicleId: shortIdSchema,
  locationId: shortIdSchema,
  energyKwh: z.number(),
  ratePerKwh: z.number(),
  chargedAt: localDateTimeSchema,
  dayOfWeek: dayOfWeekSchema,
  notes: z.string().max(MAX_NOTES_CHARS).optional()
});

const turnSchema = z.discriminatedUnion('role', [
  z.strictObject({ role: z.literal('user'), text: z.string().max(MAX_MESSAGE_CHARS) }),
  z.strictObject({
    role: z.literal('assistant'),
    reply: sessionResponseSchema,
    outcome: z.enum(['approved', 'discarded']).optional(),
    matched: z.number().int().min(0).optional()
  })
]);

const messageSchema = z.string().trim().min(1).max(MAX_MESSAGE_CHARS);
const historySchema = z.array(turnSchema).max(MAX_HISTORY_TURNS);

const sessionContextSchema = z.strictObject({
  now: localDateTimeSchema,
  dayOfWeek: dayOfWeekSchema,
  timeZone: z.string().max(64),
  vehicles: z.array(refSchema).max(MAX_REFS),
  locations: z.array(refSchema).max(MAX_REFS),
  defaults: z.strictObject({
    vehicleId: shortIdSchema.optional(),
    locationId: shortIdSchema.optional()
  }),
  sessions: z.array(contextSessionSchema).max(MAX_CONTEXT_SESSIONS),
  hasMoreSessions: z.boolean()
});

const lookupSchema = z.strictObject({
  findSessions: findSessionsSchema,
  matched: z.number().int().min(0),
  totalKwh: z.number().min(0),
  totalCost: z.number().min(0),
  sessions: z.array(contextSessionSchema).max(MAX_FOUND_SESSIONS)
});

// Each area has its own context, so a request with another area's context is rejected
export const assistantRequestSchema: z.ZodType<AssistantRequest> = z.discriminatedUnion('area', [
  z.strictObject({
    area: z.literal('sessions'),
    message: messageSchema,
    history: historySchema,
    context: sessionContextSchema,
    lookup: lookupSchema.optional()
  })
]);

// The client checks the Worker's reply too, so a bad deploy cannot hand malformed data to the resolver
export const assistantResponseSchema: z.ZodType<AssistantResponse> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('final'), reply: sessionResponseSchema }),
  z.object({ type: z.literal('error'), code: errorCodeSchema })
]);

export type ProposeSession = z.infer<typeof proposeSessionSchema>;
export type FindSessions = z.infer<typeof findSessionsSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type ErrorCode = z.infer<typeof errorCodeSchema>;
