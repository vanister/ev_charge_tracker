import type { AssistantArea } from '../../shared/assistant-types';
import { SESSION_TOOLS } from '../tools/sessionTools';
import type { AreaDefinition } from '../worker-types';
import { SESSIONS_PROMPT } from './prompts/sessions';

// A new area adds one entry here: its prompt and the tools the model may call for it
export const AREAS: Record<AssistantArea, AreaDefinition> = {
  sessions: { prompt: SESSIONS_PROMPT, tools: SESSION_TOOLS }
};
