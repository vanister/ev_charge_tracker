import { z } from 'zod';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  proposeSessionSchema,
  type ToolDefinition
} from '../../../shared/assistant-tools';

export const RESPOND_TOOL_NAME = 'respond';
export const PROPOSE_SESSION_TOOL_NAME = 'proposeSession';
export const FIND_SESSIONS_TOOL_NAME = 'findSessions';

const respondArgsSchema = z.object({
  type: z.enum(['answer', 'question']),
  text: z.string().max(MAX_ASSISTANT_TEXT_CHARS)
});

// The ranges the app's own filters offer
const findSessionsArgsSchema = z.object({
  range: z
    .enum(['7d', '14d', '31d', '3m', '6m', '12m', 'all'])
    .optional()
    .describe('How far back to look, in days (d) or months (m). Leave out for all.'),
  vehicleId: z.string().optional(),
  locationId: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional().describe('asc is oldest first, desc is newest first.'),
  limit: z.number().int().min(1).optional().describe('Leave out for every match.')
});

// Proposals have their own tool, so the model picks one before it writes any args. In a shared tool
// it wrote a correct proposal, then a question as the text, and the proposal was lost.
// These only describe the args to the model; the Worker checks them with sessionResponseSchema
export const SESSION_TOOLS: ToolDefinition[] = [
  {
    name: RESPOND_TOOL_NAME,
    description: 'Answer the user or ask them one question.',
    argsSchema: respondArgsSchema
  },
  {
    name: PROPOSE_SESSION_TOOL_NAME,
    description: 'Propose adding or changing a session. The user sees it as a card to approve.',
    argsSchema: proposeSessionSchema
  },
  // Nothing runs it yet, so a call is still a model_error. The evals check that the model calls it
  {
    name: FIND_SESSIONS_TOOL_NAME,
    description:
      'Look up the saved sessions, including ones not in context.sessions. Use it when context.sessions cannot answer the question.',
    argsSchema: findSessionsArgsSchema
  }
];
