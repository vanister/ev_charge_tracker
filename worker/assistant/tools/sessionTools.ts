import { z } from 'zod';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  proposeSessionSchema,
  type ToolDefinition
} from '../../../shared/assistant-tools';

export const RESPOND_TOOL_NAME = 'respond';

// One flat object instead of sessionResponseSchema's union, which Gemma mishandles as tool
// parameters. This only describes the args to the model; the Worker checks them with
// sessionResponseSchema
const respondArgsSchema = z.object({
  type: z.enum(['answer', 'question', 'proposal']),
  text: z.string().max(MAX_ASSISTANT_TEXT_CHARS).nullable(),
  proposeSession: proposeSessionSchema.nullish()
});

export const SESSION_TOOLS: ToolDefinition[] = [
  {
    name: RESPOND_TOOL_NAME,
    description: 'Send your reply to the user: an answer, a question or a session proposal.',
    argsSchema: respondArgsSchema
  }
];
