import type { AssistantArea } from '../../shared/assistant-types';
import { DASHBOARD_TOOLS } from './tools/dashboardTools';
import { SESSION_TOOLS } from './tools/sessionTools';
import type { AreaDefinition } from './area-types';
import { DASHBOARD_PROMPT } from './prompts/dashboard';
import { SESSIONS_PROMPT } from './prompts/sessions';

// A new area adds one entry here: its prompt and the tools the model may call for it
export const AREAS: Record<AssistantArea, AreaDefinition> = {
  sessions: { prompt: SESSIONS_PROMPT, tools: SESSION_TOOLS },
  dashboard: { prompt: DASHBOARD_PROMPT, tools: DASHBOARD_TOOLS }
};
