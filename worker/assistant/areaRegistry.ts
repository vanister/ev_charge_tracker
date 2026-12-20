import { sessionResponseSchema } from '../../shared/assistant-tools';
import type { AssistantArea } from '../../shared/assistant-types';
import { SESSION_TOOLS } from './tools/sessionTools';
import type { AreaDefinition } from './area-types';
import { SESSIONS_PROMPT } from './prompts/sessions';

// A new area adds one entry here: its prompt, the tools the model may call and its final reply
export const AREAS: Record<AssistantArea, AreaDefinition> = {
  sessions: { prompt: SESSIONS_PROMPT, tools: SESSION_TOOLS, finalSchema: sessionResponseSchema }
};
