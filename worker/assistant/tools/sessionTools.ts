import { z } from 'zod';
import {
  findSessionsSchema,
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
  {
    name: FIND_SESSIONS_TOOL_NAME,
    description:
      'Look up the saved sessions, including ones not in context.sessions. Use it when context.sessions cannot answer the question. When the user names a time span, always set from, even with a location or vehicle.',
    argsSchema: findSessionsSchema
  }
];
